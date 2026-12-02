// The four ratings, saved preferences and the tagger's second opinion on "safe" (no network, no database).
// Run: bun --no-env-file test tests   (or: node --experimental-strip-types --test tests/)
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRatings, normalizeRatingPreference, ratingFilter } from '../lib/contentFilters';
import { parseRatingsCookie } from '../lib/postsQuery';
import { mapDanbooruRating } from '../lib/danbooru';
import { raisedRating, isShowcaseSafe, suggestedRating } from '../lib/ratingRules';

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
  it('moves safe posts the tagger finds suggestive, and only raises', () => {
    assert.equal(raisedRating('safe', scores(0.95, 0.05)), null);
    assert.equal(raisedRating('safe', scores(0.3, 0.7)), 'sensitive');
    assert.equal(raisedRating('safe', scores(0.2, 0.1, 0.7)), 'questionable');
    assert.equal(raisedRating('safe', scores(0.05, 0.1, 0.2, 0.65)), 'explicit');
    assert.equal(raisedRating('safe', scores(0.45, 0.3)), null); // unsure: not more unsafe than safe
    assert.equal(raisedRating('sensitive', scores(0, 0, 0, 1)), null);
    assert.equal(raisedRating('questionable', scores(1, 0)), null);
    assert.equal(raisedRating('safe', null), null);
  });

  it('suggests the rating the check after upload would give', () => {
    assert.equal(suggestedRating(scores(0.8, 0.2)), 'safe');
    assert.equal(suggestedRating(scores(0.3, 0.7)), 'sensitive');
    assert.equal(suggestedRating(scores(0.05, 0.1, 0.2, 0.65)), 'explicit');
    assert.equal(suggestedRating(null), null);
  });

  it('only showcases posts the tagger is sure are safe', () => {
    assert.equal(isShowcaseSafe(scores(0.93, 0.05)), true);
    assert.equal(isShowcaseSafe(scores(0.6, 0.4)), false);
    assert.equal(isShowcaseSafe(null), false);
    assert.equal(isShowcaseSafe({}), false);
  });
});
