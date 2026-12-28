const PAGE_SIZE = 100; // the most the API returns at once

/** Every item of a paged list, so searching on the screen misses nothing. An item that moved between pages appears once. */
export async function loadAllPages(request, endpoint) {
  const items = new Map();
  for (let page = 1; ; page += 1) {
    const { data } = await request(`${endpoint}${endpoint.includes("?") ? "&" : "?"}page=${page}&pageSize=${PAGE_SIZE}`);
    data.forEach((item) => items.set(item.id, item));
    if (data.length < PAGE_SIZE) return [...items.values()];
  }
}
