// Report 3.5.2.9: every behaviour event records where it happened (behavior_events.source).
// The client names the screen in the X-Event-Source header; controllers read it and pass it to the
// services that record events. Missing or unknown values become OTHER.
const SOURCES = Object.freeze(['FOR_YOU', 'FOLLOWING', 'EXPLORE', 'REELS', 'STORIES', 'PROFILE', 'SEARCH', 'POST_DETAIL', 'NOTIFICATIONS', 'OTHER']);
const DEFAULT_SOURCE = 'OTHER';

const normalize = value => {
    const source = typeof value === 'string' ? value.trim().toUpperCase() : '';
    return SOURCES.includes(source) ? source : DEFAULT_SOURCE;
};

exports.SOURCES = SOURCES;
exports.DEFAULT_SOURCE = DEFAULT_SOURCE;
exports.normalize = normalize;
exports.fromRequest = req => normalize(req.get('X-Event-Source'));
