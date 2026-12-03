'use client';

import { useState, useRef, useEffect } from 'react';
import { X, Tag as TagIcon, Sparkles, EyeOff, AlertTriangle, Wand2, Plus, Loader2, ImagePlus, RefreshCw, Check, Link2 } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/AuthContext';
import axios from 'axios';
import { useRouter } from 'next/navigation';
import { Tag as TagModel } from '@/lib/models';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { normalizeTagName } from '@/lib/tagName';
import { detectAiProvenance, type AiProvenance } from '@/lib/aiProvenance';

type TagType = 'general' | 'artist' | 'character' | 'copyright' | 'meta';
type TagData = { name: string; type: TagType };
type Rating = 'safe' | 'sensitive' | 'questionable' | 'explicit';
type SuggestedTag = TagData & { score: number; recommended: boolean; isNew: boolean };

const RATING_ORDER: Rating[] = ['safe', 'sensitive', 'questionable', 'explicit'];
// Keep in sync with MIN_TAGS in lib/autotagApply.ts (the server enforces it)
const MIN_TAGS = 5;

/** Re-encode an image as a ≤768px JPEG on a white background, or null if the browser can't decode it. */
async function shrinkForTagging(file: File): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 768 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9));
  } catch {
    return null;
  }
}

/** The server's error message from a failed axios request, if it sent one. */
function apiError(err: unknown): string | undefined {
  return axios.isAxiosError(err) ? err.response?.data?.error : undefined;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const RATING_INFO: Record<Rating, { label: string; hint: string; dot: string; active: string }> = {
  safe: { label: 'Safe', hint: 'Nothing suggestive at all', dot: 'bg-emerald-400', active: 'border-emerald-500/50 bg-emerald-500/10' },
  sensitive: { label: 'Sensitive', hint: 'Suggestive, but no nudity', dot: 'bg-sky-400', active: 'border-sky-500/50 bg-sky-500/10' },
  questionable: { label: 'Questionable', hint: 'Partial nudity or sexual themes', dot: 'bg-amber-400', active: 'border-amber-500/50 bg-amber-500/10' },
  explicit: { label: 'Explicit', hint: 'Sexual acts or exposed genitals', dot: 'bg-rose-400', active: 'border-rose-500/50 bg-rose-500/10' },
};

const TAG_DOT: Record<string, string> = {
  artist: 'bg-red-400',
  copyright: 'bg-purple-400',
  character: 'bg-green-400',
  general: 'bg-blue-400',
  meta: 'bg-yellow-400',
};

const TAG_CHIP: Record<string, string> = {
  artist: 'bg-red-500/10 text-red-300 border-red-500/20',
  copyright: 'bg-purple-500/10 text-purple-300 border-purple-500/20',
  character: 'bg-green-500/10 text-green-300 border-green-500/20',
  general: 'bg-blue-500/10 text-blue-300 border-blue-500/20',
  meta: 'bg-yellow-500/10 text-yellow-300 border-yellow-500/20',
};

const suggestionColors: Record<TagType, string> = {
  artist: 'border-red-500/30 text-red-400 hover:bg-red-500/10',
  copyright: 'border-purple-500/30 text-purple-400 hover:bg-purple-500/10',
  character: 'border-green-500/30 text-green-400 hover:bg-green-500/10',
  general: 'border-blue-500/30 text-blue-400 hover:bg-blue-500/10',
  meta: 'border-yellow-500/30 text-yellow-400 hover:bg-yellow-500/10',
};

export default function UploadForm() {
  const { user } = useAuth();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [tags, setTags] = useState<TagData[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [tagSuggestions, setTagSuggestions] = useState<TagModel[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [rating, setRating] = useState<Rating>('safe');
  // A ref, not state: suggestions arrive asynchronously and must see the latest value
  const ratingTouchedRef = useRef(false);
  const [isAIGenerated, setIsAIGenerated] = useState(false);
  // Set when the file itself says it was AI-made; locks the checkbox on
  const [aiProvenance, setAiProvenance] = useState<AiProvenance | null>(null);
  const provenanceCheckRef = useRef(0);
  const [postAnonymously, setPostAnonymously] = useState(false);
  const [source, setSource] = useState('');
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);

  // Autotagger suggestions
  const [autotagEnabled, setAutotagEnabled] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestedTags, setSuggestedTags] = useState<SuggestedTag[]>([]);
  const [suggestedRating, setSuggestedRating] = useState<{ value: Rating; score: number } | null>(null);
  const [suggestError, setSuggestError] = useState('');
  const suggestRequestRef = useRef(0);

  useEffect(() => {
    axios.get('/api/autotag')
      .then((res) => setAutotagEnabled(Boolean(res.data?.enabled)))
      .catch(() => setAutotagEnabled(false));
  }, []);

  const clearSuggestions = () => {
    suggestRequestRef.current++;
    setSuggesting(false);
    setSuggestedTags([]);
    setSuggestedRating(null);
    setSuggestError('');
  };

  const requestSuggestions = async (image: File) => {
    const requestId = ++suggestRequestRef.current;
    setSuggesting(true);
    setSuggestError('');
    setSuggestedTags([]);
    setSuggestedRating(null);
    try {
      const formData = new FormData();
      // Send a small copy decoded by the browser: much less to upload, and it
      // works for any format the browser can show even if the server can't decode it.
      formData.append('file', (await shrinkForTagging(image)) ?? image);
      const response = await axios.post('/api/autotag', formData);
      if (requestId !== suggestRequestRef.current || !response.data.success) return;
      setSuggestedTags(response.data.tags || []);
      const predicted: { value: Rating; score: number } | null = response.data.rating;
      setSuggestedRating(predicted);
      // Only ever raise the rating on its own, and never override a manual pick
      if (predicted && !ratingTouchedRef.current) {
        setRating((current) =>
          RATING_ORDER.indexOf(predicted.value) > RATING_ORDER.indexOf(current) ? predicted.value : current
        );
      }
    } catch (err) {
      if (requestId !== suggestRequestRef.current) return;
      setSuggestError(apiError(err) || 'Tag suggestions are unavailable right now');
    } finally {
      if (requestId === suggestRequestRef.current) setSuggesting(false);
    }
  };

  const addSuggestedTag = (tag: SuggestedTag) => {
    setTags((prev) => (prev.some((t) => t.name === tag.name) ? prev : [...prev, { name: tag.name, type: tag.type }]));
  };

  const pendingSuggestions = suggestedTags.filter((s) => !tags.some((t) => t.name === s.name));
  const pendingRecommended = pendingSuggestions.filter((s) => s.recommended);

  const addAllRecommended = () => {
    setTags((prev) => [
      ...prev,
      ...pendingRecommended
        .filter((s) => !prev.some((t) => t.name === s.name))
        .map((s) => ({ name: s.name, type: s.type })),
    ]);
  };

  const selectFile = (selectedFile: File) => {
    if (!selectedFile.type.startsWith('image/')) {
      setError(`${selectedFile.name} isn't an image`);
      return;
    }
    setError('');
    setFile(selectedFile);
    setDimensions(null);
    // Read the original bytes (metadata intact) for AI provenance
    setAiProvenance(null);
    const check = ++provenanceCheckRef.current;
    selectedFile.arrayBuffer().then((buf) => {
      if (check !== provenanceCheckRef.current) return; // another file was picked meanwhile
      const found = detectAiProvenance(new Uint8Array(buf));
      setAiProvenance(found);
      if (found) setIsAIGenerated(true);
    }).catch(() => {});
    if (autotagEnabled) {
      requestSuggestions(selectedFile);
    } else {
      clearSuggestions();
    }
    setPreview(URL.createObjectURL(selectedFile));
  };

  const removeFile = () => {
    setFile(null);
    setAiProvenance(null);
    provenanceCheckRef.current++;
    setPreview(null);
    setDimensions(null);
    clearSuggestions();
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) selectFile(selectedFile);
  };

  // Object URLs hold the file in memory until revoked
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  // Drop an image anywhere on the page
  const dragDepthRef = useRef(0);
  const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes('Files');
  const dropHandlers = {
    onDragEnter: (e: React.DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current++;
      setDragging(true);
    },
    onDragOver: (e: React.DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setDragging(false);
    },
    onDrop: (e: React.DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setDragging(false);
      const dropped = e.dataTransfer.files?.[0];
      if (dropped) selectFile(dropped);
    },
  };

  // Paste an image from the clipboard
  const selectFileRef = useRef(selectFile);
  selectFileRef.current = selectFile;
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const pasted = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'));
      if (!pasted) return;
      e.preventDefault();
      selectFileRef.current(pasted);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  useEffect(() => {
    if (tagInput.trim().length === 0) {
      setTagSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    // Debounce so we don't fire a request on every keystroke.
    const t = setTimeout(() => fetchTagSuggestions(), 200);
    return () => clearTimeout(t);
  }, [tagInput]);

  const fetchTagSuggestions = async () => {
    try {
      const response = await axios.get('/api/tags', { params: { suggest: tagInput.trim(), limit: 10 } });
      if (response.data.success) {
        setTagSuggestions(response.data.suggestions);
        setShowSuggestions(true);
      }
    } catch (error) {
      console.error('Error fetching suggestions:', error);
    }
  };

  const addTag = (tag: TagModel) => {
    if (!tags.some(t => t.name === tag.name)) {
      setTags([...tags, { name: tag.name, type: tag.type }]);
    }
    setTagInput('');
    setShowSuggestions(false);
    inputRef.current?.focus();
  };

  const addManualTag = () => {
    const newTag = normalizeTagName(tagInput);
    if (newTag && !tags.some(t => t.name === newTag)) {
      setTags([...tags, { name: newTag, type: 'general' }]);
      setTagInput('');
    }
  };

  const handleTagAdd = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const normalizedInput = normalizeTagName(tagInput);
      const hasSuggestions = tagSuggestions.length > 0 && showSuggestions;
      const topSuggestion = hasSuggestions ? tagSuggestions[0] : null;

      // Only accept the top suggestion on Enter if it exactly matches the input
      if (topSuggestion && topSuggestion.name.toLowerCase() === normalizedInput) {
        addTag(topSuggestion);

        // Check for complementary tags
        const complementaryTags = await fetchComplementaryTags(topSuggestion.name);
        if (complementaryTags.length > 0) {
          const complementary = complementaryTags[0];
          if (!tags.some(t => t.name === complementary.name)) {
            setTags(prev => [...prev, { name: complementary.name, type: complementary.type }]);
          }
        }
      } else {
        addManualTag();
      }
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  const fetchComplementaryTags = async (tagName: string): Promise<TagModel[]> => {
    try {
      const response = await axios.post('/api/tags/complementary', { tag: tagName });
      if (response.data.success) {
        return response.data.suggestions;
      }
    } catch (error) {
      console.error('Error fetching complementary tags:', error);
    }
    return [];
  };

  const removeTag = (tagToRemove: string) => {
    setTags(tags.filter((tag) => tag.name !== tagToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!file) {
      setError('Please select an image');
      return;
    }

    // Same 100 MB cap as /api/upload; saves uploading a file only to have it refused.
    if (file.size > 100 * 1024 * 1024) {
      setError(`This file is ${(file.size / (1024 * 1024)).toFixed(1)} MB. Images can be up to 100 MB.`);
      return;
    }

    if (tags.length < MIN_TAGS) {
      setError(`Please add at least ${MIN_TAGS} tags (${tags.length} so far)`);
      return;
    }

    setError('');
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('tags', JSON.stringify(tags));
      formData.append('rating', rating);
      formData.append('isAIGenerated', isAIGenerated.toString());
      formData.append('postAnonymously', postAnonymously.toString());
      if (source) formData.append('source', source);
      if (description) formData.append('description', description);

      const response = await axios.post('/api/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (response.data.success) {
        router.push(`/image/${response.data.image.sequentialId}`);
      }
    } catch (err) {
      setError(apiError(err) || 'Failed to upload image');
    } finally {
      setUploading(false);
    }
  };

  const tagsNeeded = Math.max(0, MIN_TAGS - tags.length);
  const fileFacts = file
    ? [
        dimensions && `${dimensions.width} × ${dimensions.height}`,
        formatBytes(file.size),
        file.type.replace('image/', '').toUpperCase(),
      ].filter(Boolean).join(' · ')
    : '';

  return (
    <div {...dropHandlers} className="relative mx-auto max-w-6xl px-4 pb-32 pt-10 sm:px-6 sm:pt-16">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
        accept="image/*"
      />

      {/* Dropping a file while the form is open replaces the image */}
      {dragging && file && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
          <div className="rounded-3xl border-2 border-dashed border-primary px-10 py-8 text-center">
            <ImagePlus className="mx-auto mb-3 h-8 w-8 text-primary" />
            <p className="text-lg font-semibold">Drop to replace the image</p>
          </div>
        </div>
      )}

      <header className="mb-8 space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{file ? 'Finishing touches' : 'Upload art'}</h1>
        <p className="text-muted-foreground">
          {file
            ? 'Tag it, rate it, and say where it came from.'
            : 'Share a piece with the community. Tags and a rating come next.'}
        </p>
        {!user && (
          <p className="text-sm text-amber-400">
            You&apos;re not signed in, so this will be posted as Anonymous.{' '}
            <Link href="/login?returnUrl=/upload" className="underline underline-offset-2 hover:text-amber-300">Sign in</Link>
          </p>
        )}
      </header>

      {!file ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              'group flex min-h-[380px] w-full flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition-colors sm:min-h-[440px]',
              dragging ? 'border-primary bg-primary/5' : 'border-border/60 hover:border-primary/50 hover:bg-muted/20'
            )}
          >
            <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-muted/60 transition-transform group-hover:scale-105">
              <ImagePlus className="h-8 w-8 text-foreground/80" />
            </span>
            <span className="text-lg font-semibold">
              {dragging ? 'Drop to upload' : (
                <>
                  <span className="pointer-coarse:hidden">Drag and drop an image, or <span className="underline underline-offset-4">browse</span></span>
                  <span className="hidden pointer-coarse:inline">Tap to choose an image</span>
                </>
              )}
            </span>
            <span className="mt-1.5 text-sm text-muted-foreground pointer-coarse:hidden">You can also paste one from your clipboard</span>
            <span className="mt-6 text-xs text-muted-foreground">PNG, JPG, WEBP, GIF or AVIF · up to 100 MB</span>
          </button>

          <ul className="grid gap-x-8 gap-y-2 px-2 text-sm text-muted-foreground sm:grid-cols-2">
            <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />Full-size originals look best</li>
            <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />Add at least {MIN_TAGS} tags: artist, series, characters</li>
            <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />Link the original post as the source</li>
            <li className="flex gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>Read the <Link href="/guidelines/tagging" className="underline underline-offset-2 hover:text-foreground">tagging guidelines</Link></span>
            </li>
          </ul>

          {error && (
            <p className="flex items-center gap-2 px-2 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />{error}
            </p>
          )}
        </div>
      ) : (
        <form id="upload-form" onSubmit={handleSubmit} className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-12">
          {/* Preview */}
          <div className="lg:sticky lg:top-24 lg:self-start">
            <div className="overflow-hidden rounded-2xl border border-border/50 bg-muted/20">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview ?? undefined}
                alt="Preview of your upload"
                onLoad={(e) => setDimensions({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
                className="mx-auto max-h-[60vh] w-full object-contain lg:max-h-[70vh]"
              />
            </div>
            <div className="mt-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium" title={file.name}>{file.name}</p>
                <p className="text-xs tabular-nums text-muted-foreground">{fileFacts}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button type="button" variant="outline" size="sm" className="h-8 rounded-lg" onClick={() => fileInputRef.current?.click()}>
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />Replace
                </Button>
                <Button type="button" variant="ghost" size="sm" className="h-8 rounded-lg text-muted-foreground" onClick={removeFile} aria-label="Remove image">
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>

          {/* Fields */}
          <div className="divide-y divide-border/40 [&>section]:py-7 [&>section:first-child]:pt-0">
            <section className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">Tags</h2>
                  <p className="text-sm text-muted-foreground">
                    Artist, series, characters and what you see.{' '}
                    <Link href="/guidelines/tagging" target="_blank" className="underline underline-offset-2 hover:text-foreground">Guidelines</Link>
                  </p>
                </div>
                <span className={cn(
                  'shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums',
                  tagsNeeded === 0
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                    : 'border-border/60 text-muted-foreground'
                )}>
                  {tags.length}/{MIN_TAGS}
                </span>
              </div>

              <div className="relative">
                <TagIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={inputRef}
                  placeholder="Type a tag and press Enter"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleTagAdd}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                  onFocus={() => tagSuggestions.length > 0 && setShowSuggestions(true)}
                  className="h-11 rounded-xl border-border/60 bg-background/50 pl-10"
                  aria-label="Add a tag"
                />
                {showSuggestions && tagSuggestions.length > 0 && (
                  <div className="absolute z-40 mt-2 w-full overflow-hidden rounded-xl border border-border/60 bg-popover shadow-2xl">
                    {tagSuggestions.map((suggestion) => (
                      <button
                        key={suggestion.name}
                        type="button"
                        className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors hover:bg-muted/60"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => addTag(suggestion)}
                      >
                        <span className="flex items-center gap-2.5">
                          <span className={cn('h-2 w-2 rounded-full', TAG_DOT[suggestion.type] ?? TAG_DOT.general)} />
                          <span className="font-medium">{suggestion.name}</span>
                        </span>
                        <span className="text-xs tabular-nums text-muted-foreground">{suggestion.count.toLocaleString()} posts</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <span
                      key={tag.name}
                      className={cn('inline-flex items-center gap-1 rounded-lg border py-1 pl-2.5 pr-1 text-xs font-medium', TAG_CHIP[tag.type] ?? TAG_CHIP.general)}
                    >
                      {tag.name}
                      <button
                        type="button"
                        onClick={() => removeTag(tag.name)}
                        className="rounded-md p-0.5 opacity-70 transition hover:bg-black/20 hover:opacity-100"
                        aria-label={`Remove ${tag.name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {autotagEnabled && (suggesting || suggestError || pendingSuggestions.length > 0) && (
                <div className="space-y-2.5 rounded-xl bg-muted/30 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <Wand2 className="h-3.5 w-3.5" />
                      Suggested from your image
                    </p>
                    {pendingRecommended.length > 0 && (
                      <Button type="button" variant="ghost" size="sm" className="h-7 rounded-lg px-2 text-xs" onClick={addAllRecommended}>
                        <Plus className="mr-1 h-3 w-3" />Add {pendingRecommended.length}
                      </Button>
                    )}
                  </div>
                  {suggesting && (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Looking at your image…
                    </p>
                  )}
                  {suggestError && !suggesting && (
                    <p className="text-xs text-muted-foreground">{suggestError}</p>
                  )}
                  {pendingSuggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {pendingSuggestions.slice(0, 40).map((tag) => (
                        <button
                          key={tag.name}
                          type="button"
                          onClick={() => addSuggestedTag(tag)}
                          title={`${Math.round(tag.score * 100)}% confidence${tag.isNew ? ' · new tag' : ''}`}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition-colors',
                            suggestionColors[tag.type] || suggestionColors.general,
                            !tag.recommended && 'border-dashed opacity-60 hover:opacity-100'
                          )}
                        >
                          <Plus className="h-3 w-3" />
                          {tag.name}
                          <span className="tabular-nums opacity-60">{Math.round(tag.score * 100)}%</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            <section className="space-y-4">
              <div>
                <h2 className="font-semibold">Rating</h2>
                <p className="text-sm text-muted-foreground">Pick the highest one that fits. When unsure, go higher.</p>
              </div>
              <div role="radiogroup" aria-label="Content rating" className="grid grid-cols-2 gap-2">
                {RATING_ORDER.map((r) => {
                  const info = RATING_INFO[r];
                  const active = rating === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => { setRating(r); ratingTouchedRef.current = true; }}
                      className={cn(
                        'rounded-xl border p-3 text-left transition-colors',
                        active ? info.active : 'border-border/50 hover:border-border hover:bg-muted/30'
                      )}
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <span className={cn('h-2 w-2 rounded-full', info.dot)} />
                        {info.label}
                        {suggestedRating?.value === r && (
                          <span className="ml-auto text-[11px] font-medium text-muted-foreground">suggested</span>
                        )}
                      </span>
                      <span className="mt-1 block text-xs leading-snug text-muted-foreground">{info.hint}</span>
                    </button>
                  );
                })}
              </div>
              {suggestedRating && rating !== suggestedRating.value && (
                <p className="text-xs text-muted-foreground">
                  The tagger thinks this is {RATING_INFO[suggestedRating.value].label} ({Math.round(suggestedRating.score * 100)}%).{' '}
                  <button
                    type="button"
                    className="underline underline-offset-2 hover:text-foreground"
                    onClick={() => { setRating(suggestedRating.value); ratingTouchedRef.current = true; }}
                  >
                    Use it
                  </button>
                </p>
              )}
            </section>

            <section className="space-y-4">
              <h2 className="font-semibold">Details</h2>
              <div className="space-y-1.5">
                <Label htmlFor="source" className="text-sm">Source <span className="font-normal text-muted-foreground">(optional)</span></Label>
                <div className="relative">
                  <Link2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="source"
                    type="url"
                    inputMode="url"
                    placeholder="https://pixiv.net/artworks/…"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    className="h-11 rounded-xl border-border/60 bg-background/50 pl-10"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="description" className="text-sm">Description <span className="font-normal text-muted-foreground">(optional)</span></Label>
                <Textarea
                  id="description"
                  placeholder="Anything worth knowing about this piece"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="min-h-[100px] resize-y rounded-xl border-border/60 bg-background/50"
                />
              </div>
            </section>

            <section className="space-y-1">
              <h2 className="mb-2 font-semibold">Options</h2>
              <label htmlFor="ai" className={cn('flex cursor-pointer items-center justify-between gap-4 rounded-xl py-2.5', aiProvenance && 'cursor-default')}>
                <span className="flex min-w-0 gap-3">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-purple-400" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">AI-generated</span>
                    <span className="block text-xs text-muted-foreground">
                      {aiProvenance
                        ? `${aiProvenance.evidence} in this file show it was made with ${aiProvenance.source}, so it's marked as AI-generated.`
                        : 'Turn on if this was made with an AI image tool'}
                    </span>
                  </span>
                </span>
                <Switch
                  id="ai"
                  checked={isAIGenerated}
                  onCheckedChange={(checked) => { if (!aiProvenance) setIsAIGenerated(checked); }}
                  disabled={!!aiProvenance}
                />
              </label>
              {user && (
                <label htmlFor="anonymous" className="flex cursor-pointer items-center justify-between gap-4 rounded-xl py-2.5">
                  <span className="flex min-w-0 gap-3">
                    <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">Post anonymously</span>
                      <span className="block text-xs text-muted-foreground">Your username won&apos;t be shown on the post</span>
                    </span>
                  </span>
                  <Switch id="anonymous" checked={postAnonymously} onCheckedChange={setPostAnonymously} />
                </label>
              )}
            </section>
          </div>
        </form>
      )}

      {/* Action bar */}
      {file && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border/50 bg-background/85 backdrop-blur-lg">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <p className={cn('min-w-0 text-sm', error ? 'text-destructive' : 'text-muted-foreground')} role={error ? 'alert' : undefined}>
              {error ? (
                <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" /><span className="line-clamp-2">{error}</span></span>
              ) : tagsNeeded > 0 ? (
                `Add ${tagsNeeded} more tag${tagsNeeded === 1 ? '' : 's'} to publish`
              ) : (
                <span className="flex items-center gap-1.5 text-emerald-400"><Check className="h-4 w-4" />Ready to publish</span>
              )}
            </p>
            <Button
              type="submit"
              form="upload-form"
              disabled={uploading}
              className="h-11 shrink-0 rounded-xl px-6 font-semibold"
            >
              {uploading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Uploading…</>) : 'Publish'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
