import {diffs} from "/static/js/state.js";

export function average(values) {
    return values.reduce((a, b) => a + b, 0) / values.length;
}

export function esc(text) {
    return String(text ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
}

export function colored(text, color) {
    return color ? `<span style="color: ${color}">${text}</span>` : text;
}

export function format_num(num) {
    let d = num < 20 ? 2 : 0;
    return new Intl.NumberFormat("en-US", {minimumFractionDigits: d}).format(num);
}

export function abbr(x) {
    x = x.trim().replace("CumpleAnos", "Cumple Anos").replace(" Facility", "").replace("GBJ Edition", "G B J").replace(/\.([^\s])/g, ' $1').replace(/\s*\([^)]*\)$/, "");
    return x.replace(":", " :").replaceAll('-', ' ').split(' ').map(word => {
        if (word == ":") return word;
        let [letter, ...rest] = Array.from(word.replace(/^[^\p{L}\p{N}]+/u, ""));
        if (!letter) return '';
        if (/\d/.test(letter)) return letter;
        let digit = rest.join("").match(/\d/);
        return (letter == letter.toLowerCase() ? letter : letter.toUpperCase()) + (digit ? digit[0] : '');
    }).join('');
}

export function diff_name(d) {
    return diffs.find(([limit]) => d < limit)[1];
}

export function diff_span(d) {
    return `<span class="${diff_name(d)}">${format_num(d)}</span>`;
}

export function sub_range(d) {
    d = Math.round(d * 100) % 100;
    if (d == 0) return "Baseline";
    if (d == 99) return "Skyline";
    if (d < 12) return "Bottom";
    if (d < 23) return "Bottom-Low";
    if (d < 34) return "Low";
    if (d < 45) return "Low-Mid";
    if (d < 56) return "Mid";
    if (d < 67) return "Mid-High";
    if (d < 78) return "High";
    if (d < 89) return "High-Peak";
    return "Peak";
}
