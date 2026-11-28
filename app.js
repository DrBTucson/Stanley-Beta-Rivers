const API_ROOT = "https://api.waterdata.usgs.gov/ogcapi/v0";
const DISCHARGE_CODE = "00060";
const stateSelect = document.querySelector("#state-select");
const riverGrid = document.querySelector("#river-grid");
const flowNote = document.querySelector("#flow-note");
const agencyLink = document.querySelector("#agency-link");
let selectionVersion = 0;

for (const state of window.RIVER_GUIDE_STATES) {
  const option = document.createElement("option");
  option.value = state.code;
  option.textContent = state.name;
  stateSelect.append(option);
}

stateSelect.addEventListener("change", () => loadState(stateSelect.value));
loadState(stateSelect.value);

function setNote(message) {
  flowNote.lastElementChild.textContent = message;
}

function makeRiverCard(river, index, state) {
  const card = document.createElement("article");
  card.className = "river-card";
  card.dataset.river = river;

  const top = document.createElement("div");
  top.className = "river-top";
  const identity = document.createElement("div");
  const rank = document.createElement("span");
  rank.className = "river-rank";
  rank.textContent = `FIELD PICK  ${String(index + 1).padStart(2, "0")}`;
  const name = document.createElement("h3");
  name.className = "river-name";
  name.textContent = river;
  identity.append(rank, name);

  const reading = document.createElement("div");
  reading.className = "flow-reading";
  reading.innerHTML = '<span class="flow-value">—</span><span class="flow-unit">FT³/S</span>';
  top.append(identity, reading);

  const status = document.createElement("div");
  status.className = "flow-status loading";
  status.textContent = "Finding nearby USGS gauges…";
  const details = document.createElement("div");
  details.className = "river-details";
  details.append(status);

  const shopLink = document.createElement("a");
  shopLink.className = "shop-search-link";
  shopLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`fly shops near ${river}, ${state.name}`)}`;
  shopLink.target = "_blank";
  shopLink.rel = "noopener noreferrer";
  shopLink.textContent = "FIND NEARBY FLY SHOPS ↗";
  details.append(shopLink);

  const flySamples = document.createElement("div");
  flySamples.className = "fly-samples";
  const flyLabel = document.createElement("span");
  flyLabel.className = "fly-label";
  flyLabel.textContent = "FLY BOX STARTERS";
  const flyList = document.createElement("ul");
  flyList.className = "fly-list";
  flyList.setAttribute("aria-label", `Suggested flies for ${river}`);
  const picks = (state.riverFlyPicks && state.riverFlyPicks[river]) || state.flyPicks;
  for (const fly of picks) {
    const item = document.createElement("li");
    item.textContent = fly;
    flyList.append(item);
  }
  flySamples.append(flyLabel, flyList);
  card.append(top, details, flySamples);
  return card;
}

async function loadState(stateCode) {
  const version = ++selectionVersion;
  const state = window.RIVER_GUIDE_STATES.find((entry) => entry.code === stateCode);
  agencyLink.href = state.agencyUrl;
  agencyLink.textContent = `${state.name} fishing regulations`;
  riverGrid.replaceChildren(...state.rivers.map((river, index) => makeRiverCard(river, index, state)));
  riverGrid.setAttribute("aria-busy", "true");
  setNote(`Searching USGS monitoring locations in ${state.name}. Possible matches are based on station names.`);
  await Promise.all(state.rivers.map(async (river) => {
    const card = [...riverGrid.children].find((item) => item.dataset.river === river);
    if (!card || version !== selectionVersion) return;
    try {
      const stations = await fetchStations(state, river);
      if (version === selectionVersion) await attachStations(card, river, stations);
    } catch (error) {
      if (version !== selectionVersion) return;
      showUnavailable(card, "USGS gauge search is unavailable right now.");
      console.error(`USGS station search failed for ${river}:`, error);
    }
  }));
  if (version === selectionVersion) {
    setNote(`USGS lookup complete for ${state.name}. Gauge names are possible matches, not verified river reaches; check each station location.`);
    riverGrid.setAttribute("aria-busy", "false");
  }
}

async function fetchStations(state, river) {
  const url = new URL(`${API_ROOT}/collections/monitoring-locations/items`);
  url.searchParams.set("f", "json");
  url.searchParams.set("limit", "1000");
  url.searchParams.set("q", stationSearchTerm(river));
  url.searchParams.set("filter", `state_code = '${state.fips}' AND site_type_code = 'ST'`);
  const stations = [];
  const visited = new Set();
  let nextUrl = url.href;
  while (nextUrl) {
    if (visited.has(nextUrl) || visited.size >= 10) {
      throw new Error("USGS station results exceeded the supported page limit");
    }
    visited.add(nextUrl);
    const response = await fetch(nextUrl);
    if (!response.ok) throw new Error(`Monitoring locations returned HTTP ${response.status}`);
    const payload = await response.json();
    stations.push(...(payload.features || []).map((feature) => {
      const properties = feature.properties || {};
      return {
        id: normalizeStationId(properties.id),
        name: properties.monitoring_location_name || "Unnamed USGS station"
      };
    }).filter((station) => station.id));
    const next = (payload.links || []).find((link) => link.rel === "next");
    if (!next) {
      nextUrl = "";
      continue;
    }
    const resolvedNext = new URL(next.href, nextUrl);
    if (resolvedNext.origin !== new URL(API_ROOT).origin) {
      throw new Error("USGS station pagination returned an unexpected host");
    }
    nextUrl = resolvedNext.href;
  }
  return [...new Map(stations.map((station) => [station.id, station])).values()];
}

function normalize(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function matchStations(river, stations) {
  const target = normalize(stationSearchTerm(river)).replace(/\s/g, "");
  if (!target) return [];
  const exactNameMatches = stations.filter((station) => normalize(station.name).replace(/\s/g, "").includes(target));
  return exactNameMatches.length ? exactNameMatches : stations.slice(0, 20);
}

function stationSearchTerm(river) {
  return river.replace(/\b(river|creek|kill|run)\b/ig, "").trim();
}

function normalizeStationId(id) {
  if (!id) return "";
  const normalized = String(id);
  return normalized.startsWith("USGS-") ? normalized : `USGS-${normalized}`;
}

function attachStations(card, river, stations) {
  const candidates = matchStations(river, stations);
  if (!candidates.length) {
    showUnavailable(card, "No matching USGS gauge found in this state.");
    return Promise.resolve();
  }

  const status = card.querySelector(".flow-status");
  if (candidates.length === 1) {
    return loadFlow(card, candidates[0]);
  }

  status.classList.remove("loading");
  status.textContent = `${candidates.length} possible gauges — choose a station`;
  const select = document.createElement("select");
  select.className = "station-select";
  select.setAttribute("aria-label", `Choose a USGS gauge for ${river}`);
  for (const station of candidates.slice(0, 50)) {
    const option = document.createElement("option");
    option.value = station.id;
    option.textContent = station.name;
    select.append(option);
  }
  select.addEventListener("change", () => {
    const station = candidates.find((candidate) => candidate.id === select.value);
    if (station) loadFlow(card, station);
  });
  card.querySelector(".river-details").append(select);
  return loadFlow(card, candidates[0]);
}

async function loadFlow(card, station) {
  const version = selectionVersion;
  const status = card.querySelector(".flow-status");
  const reading = card.querySelector(".flow-reading");
  reading.querySelector(".flow-value").textContent = "—";
  reading.querySelector(".flow-unit").textContent = "FT³/S";
  status.className = "flow-status loading";
  status.textContent = "Loading latest streamflow…";
  const url = new URL(`${API_ROOT}/collections/continuous/items`);
  url.searchParams.set("f", "json");
  url.searchParams.set("limit", "10000");
  url.searchParams.set("monitoring_location_id", station.id);
  url.searchParams.set("parameter_code", DISCHARGE_CODE);
  url.searchParams.set("time", `${new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()}/${new Date().toISOString()}`);
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Streamflow returned HTTP ${response.status}`);
    const payload = await response.json();
    const observations = (payload.features || []).map((feature) => feature.properties || {});
    const latest = observations
      .filter((item) => item.value !== null && item.value !== undefined && Number.isFinite(Number(item.value)))
      .sort((a, b) => Date.parse(b.time) - Date.parse(a.time))[0];
    if (version !== selectionVersion || !card.isConnected) return;
    if (!latest) {
      showUnavailable(card, "Gauge found, but no recent flow reading is available.", station);
      return;
    }
    const unit = latest.unit_of_measure || "ft³/s";
    reading.querySelector(".flow-value").textContent = Number(latest.value).toLocaleString(undefined, { maximumFractionDigits: 0 });
    reading.querySelector(".flow-unit").textContent = unit;
    status.className = "flow-status";
    status.textContent = station.name;
    const time = document.createElement("time");
    time.className = "flow-time";
    time.dateTime = latest.time || "";
    time.textContent = formatTimestamp(time.dateTime);
    status.append(time);
    addStationLink(card, station);
  } catch (error) {
    if (version !== selectionVersion || !card.isConnected) return;
    showUnavailable(card, "Flow reading unavailable right now.", station);
    console.error(`USGS streamflow failed for ${station.id}:`, error);
  }
}

function showUnavailable(card, message, station) {
  const status = card.querySelector(".flow-status");
  status.className = "flow-status";
  status.textContent = message;
  if (station) {
    const name = document.createElement("span");
    name.className = "flow-time";
    name.textContent = station.name;
    status.append(name);
    addStationLink(card, station);
  }
}

function addStationLink(card, station) {
  const link = card.querySelector(".gauge-link") || document.createElement("a");
  link.className = "gauge-link";
  link.href = `https://waterdata.usgs.gov/monitoring-location/${encodeURIComponent(station.id)}/`;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "USGS STATION ↗";
  card.querySelector(".river-details").append(link);
}

function formatTimestamp(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Timestamp not provided by USGS";
  return `Updated ${new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium", timeStyle: "short", timeZoneName: "short"
  }).format(date)}`;
}
