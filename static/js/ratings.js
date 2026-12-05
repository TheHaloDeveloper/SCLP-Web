import {state} from "/static/js/state.js";
import {average} from "/static/js/util.js";

const TIERS = [
    [98, "#d600ff"],
    [95, "#a120ec"],
    [92, "#6b40d9"],
    [90, "#5d57e2"],
    [87, "#506eeb"],
    [83, "#4285f4"],
    [80, "#3d91be"],
    [77, "#399c89"],
    [73, "#34a853"],
    [70, "#73b148"],
    [67, "#b2b93d"],
    [63, "#f1c232"],
    [60, "#edb234"],
    [57, "#eaa136"],
    [53, "#e69138"],
    [50, "#dd6125"],
    [40, "#d53013"],
    [30, "#cc0000"],
    [20, "#bb3333"],
    [0, "#797981"],
];

const QUALITY_COLORS = {
    "SS": "#d600ff", "S+": "#a120ec", "S": "#6b40d9", "S-": "#5d57e2",
    "A+": "#506eeb", "A": "#4285f4", "A-": "#3d91be",
    "B+": "#399c89", "B": "#34a853", "B-": "#73b148",
    "C+": "#b2b93d", "C": "#f1c232", "C-": "#edb234",
    "D+": "#eaa136", "D": "#e69138", "D-": "#dd6125",
    "F+": "#d53013", "F": "#cc0000", "F-": "#bb3333",
    "X": "#797981", "Z": "#797981",
};

export const QUALITY_ORDER = Object.fromEntries(Object.keys(QUALITY_COLORS).map((q, i) => [q, i]));

export function quality_span(q) {
    return q ? `<span style="color: ${QUALITY_COLORS[q]}">${q}</span>` : "-";
}

export function avg_quality(tower_ids) {
    let ranks = tower_ids.map(id => state.tower_lookup[id]).filter(t => t && t.quality != null).map(t => QUALITY_ORDER[t.quality]);
    if (ranks.length == 0) return null;
    let avg_rank = average(ranks);
    return Object.keys(QUALITY_ORDER).reduce((best, key) => Math.abs(QUALITY_ORDER[key] - avg_rank) < Math.abs(QUALITY_ORDER[best] - avg_rank) ? key : best);
}

export function enjoyability_span(v) {
    if (v == null) return "-";
    return `<span style="color: ${TIERS.find(([min]) => Math.round(v) >= min)[1]}">${Math.round(v)}</span>`;
}

export function tower_enjoyability(t) {
    return t.votes >= 3 ? t.enjoyability : null;
}

export function avg_enjoyability(tower_ids) {
    let values = tower_ids.map(id => state.tower_lookup[id]).filter(Boolean).map(tower_enjoyability).filter(v => v != null);
    return values.length ? average(values) : null;
}
