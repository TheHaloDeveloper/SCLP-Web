export function read_sort(name, fallback) {
    return {key: $(`#${name}-sort`).val() || fallback, sign: $(`#${name}-sort-dir`).attr("data-dir") == "asc" ? -1 : 1};
}

export function sort_items(items, columns, {key, sign}, tie = () => 0) {
    let {value, has} = columns[key];
    return (has ? items.filter(has) : [...items]).sort((a, b) => sign * (value(b) - value(a)) || tie(a, b, sign));
}

export function bind_sort(name, sort, dir, render) {
    let select = $(`#${name}-sort`);
    let button = $(`#${name}-sort-dir`);
    let show = d => button.attr("data-dir", d).html(d == "desc" ? "↓" : "↑");

    select.val(localStorage.getItem(`sclp-${name}-sort`) || sort);
    select.on("change", function () {
        localStorage.setItem(`sclp-${name}-sort`, $(this).val());
        render();
    });

    show(localStorage.getItem(`sclp-${name}-sort-dir`) || dir);
    button.on("click", function () {
        let next = button.attr("data-dir") == "asc" ? "desc" : "asc";
        show(next);
        localStorage.setItem(`sclp-${name}-sort-dir`, next);
        render();
    });
}
