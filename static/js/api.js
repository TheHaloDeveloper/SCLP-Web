import {version} from "/static/js/state.js";

let cache = {};

export function fetch_json(path) {
    cache[path] ??= fetch(`${path}?v=${version}`).then(r => r.json());
    return cache[path];
}
