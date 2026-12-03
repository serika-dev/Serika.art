// The four ratings, saved preferences and the CLIP second opinion on "safe" (no network, no database).
// Run: bun --no-env-file test tests   (or: node --experimental-strip-types --test tests/)
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRatings, normalizeRatingPreference, ratingFilter } from '../lib/contentFilters';
import { parseRatingsCookie } from '../lib/postsQuery';
import { mapDanbooruRating } from '../lib/danbooru';
import { raisedRating, isShowcaseSafe, suggestedRating, suggestionConfidence } from '../lib/ratingRules';

const scores = (safe: number, sensitive: number, questionable = 0, explicit = 0) => ({ safe, sensitive, questionable, explicit });

describe('ratings', () => {
  it('keeps valid ratings in order, mildest first', () => {
    assert.deepEqual(normalizeRatings(['explicit', 'nope', 'safe', 'sensitive']), ['safe', 'sensitive', 'explicit']);
    assert.deepEqual(normalizeRatings(['nope']), ['safe']);
    assert.deepEqual(normalizeRatings(['explicit']), ['explicit']);
    assert.equal(ratingFilter(['safe', 'sensitive', 'questionable', 'explicit']), null);
    assert.deepEqual(ratingFilter(['sensitive'])?.params, ['sensitive']);
  });

  it('adds sensitive to old preferences that showed questionable or explicit', () => {
    assert.deepEqual(normalizeRatingPreference(['safe', 'questionable']), ['safe', 'sensitive', 'questionable']);
    assert.deepEqual(normalizeRatingPreference(['safe']), ['safe']);
    // legacy cookie gets it, the new cookie is taken as saved (so sensitive can be switched off)
    assert.deepEqual(parseRatingsCookie(undefined, 'safe%2Cexplicit'), ['safe', 'sensitive', 'explicit']);
    assert.deepEqual(parseRatingsCookie('safe%2Cexplicit', 'safe%2Cexplicit'), ['safe', 'explicit']);
    assert.deepEqual(parseRatingsCookie(undefined, undefined), ['safe']);
  });

  it('maps Danbooru ratings, leaving "sensitive" to the tagger', () => {
    assert.equal(mapDanbooruRating('g'), 'safe');
    assert.equal(mapDanbooruRating('s'), 'safe'); // too broad: the tagger decides
    assert.equal(mapDanbooruRating('q'), 'questionable');
    assert.equal(mapDanbooruRating('e'), 'explicit');
    assert.equal(mapDanbooruRating('?'), 'sensitive');
  });
});

describe('rating check', () => {
  it('moves safe posts CLIP finds suggestive to sensitive, and only raises', () => {
    assert.equal(raisedRating('safe', 0.02), null);
    assert.equal(raisedRating('safe', 0.5), null);
    assert.equal(raisedRating('safe', 0.65), 'sensitive');
    assert.equal(raisedRating('safe', 0.99), 'sensitive'); // never straight to questionable/explicit
    assert.equal(raisedRating('sensitive', 0.99), null);
    assert.equal(raisedRating('questionable', 0.01), null);
    assert.equal(raisedRating('safe', null), null);
    assert.equal(raisedRating('safe', undefined), null);
  });

  it('suggests a rating for new posts', () => {
    assert.equal(suggestedRating(scores(0.8, 0.2), 0.03), 'safe');
    // the WD tagger's "sensitive" alone (comic pages, fights) doesn't make it sensitive
    assert.equal(suggestedRating(scores(0.3, 0.7), 0.1), 'safe');
    assert.equal(suggestedRating(scores(0.3, 0.7), 0.9), 'sensitive');
    assert.equal(suggestedRating(scores(0.2, 0.1, 0.7), 0.9), 'questionable');
    assert.equal(suggestedRating(scores(0.05, 0.1, 0.2, 0.65), 0.2), 'explicit');
    assert.equal(suggestedRating(null, 0.8), 'sensitive');
    assert.equal(suggestedRating(scores(0.3, 0.7)), 'safe'); // no CLIP score
    assert.equal(suggestedRating(null), null);
    assert.equal(suggestionConfidence('sensitive', null, 0.8), 0.8);
    assert.ok(Math.abs(suggestionConfidence('safe', scores(0.6, 0.4), 0.1) - 0.9) < 1e-9);
    assert.equal(suggestionConfidence('explicit', scores(0.05, 0.1, 0.2, 0.65), 0.2), 0.65);
  });

  it('only showcases posts both checks find plainly safe', () => {
    assert.equal(isShowcaseSafe(scores(0.93, 0.05), 0.01), true);
    assert.equal(isShowcaseSafe(scores(0.93, 0.05), 0.4), false);
    assert.equal(isShowcaseSafe(scores(0.6, 0.4), 0.01), false);
    assert.equal(isShowcaseSafe(scores(0.93, 0.05), null), false);
    assert.equal(isShowcaseSafe(null, 0.01), false);
    assert.equal(isShowcaseSafe({}, undefined), false);
  });
});
