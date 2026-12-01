# Operations dashboard: fleet and flight mockups

Static mockups for approval, before Tasks 9 to 13 build the pages.

| File | Page |
|---|---|
| `fleet.html` | `/` Fleet |
| `flight.html` | `/flights/[id]`, shown for `flt_1`, with the `flt_3` and `flt_2` states below it |
| `screens/fleet-1440.png`, `screens/fleet-390.png` | Fleet at desktop and phone width |
| `screens/flight-1440.png`, `screens/flight-390.png` | Flight at desktop and phone width |

Open the HTML files directly in a browser. They need no build and no script; they load
the three Google fonts. Yellow dashed boxes in monospace are notes for review, not product
copy.

## Where the values come from

- **Seed values.** Drone ids, flight ids, start and end times, every summary value, the
  `ord_1` link and its items, pads and status, the messages and their times, and the
  radio gap (0:02 to 0:03) and internet gap (0:03 to 0:10) of `flt_1` are the values in
  `dashboard/test/seed.sql` (see the plan's Shared reference).
- **Illustrative values.** The seed has no live state, so the live fields on the fleet
  cards (online, age, mode, armed, battery, GPS quality, trip state) are made up within
  the values `/state` can return. The chart lines on the flight page are illustrative:
  `flt_1` has five samples in the seed (two with data before the gaps, one after), so the
  drawing keeps those points and fills the rest of the 80 s with plausible values.
- **Not in the seed.** `charlie` stands for a registered drone that has never flown.
  `flt_9` stands for an id with no flight.
- **The seed's own mismatch.** The `flt_1` summary says max height 10 m and distance
  342.9 m, but its five samples never pass 5 m and move about 22 m. The summary is the
  seed's; the chart follows the samples. The built page shows whatever D1 holds.
- **Times.** Seed times are milliseconds from 0, so dates read 1 Jan 1970. The mockups
  show times of day in UTC, and flight-page times as time since the flight started.
- **Maps.** The flown path and the filed route are drawn as a schematic from the seed's
  made-up coordinates (latitude 1.0 to 1.0002, longitude 2.0). The built page draws them
  on Leaflet with OpenStreetMap tiles and their attribution. No real place appears.

## Shared layout

- An 8 px ink band across the top, then a 56 px nav row: the wordmark `Packet` on the
  left (links to Fleet), and `Fleet`, `Flights`, `Deliveries`, `Log` on the right. The
  current page's link is underlined (`aria-current="page"`). On a flight page the
  current link is `Flights`.
- Content width up to 1344 px, side margin `clamp(20px, 4vw, 48px)`.
- Tokens: red `#b4432f`, ink `#111111`, mustard `#d3a13f`, white. Libre Franklin 600 for
  the wordmark, page titles and nav; Atkinson Hyperlegible Next for body text and values;
  Barlow Condensed 600 caps for labels. Light only, like the landing site.
- A panel is a 1.5 px ink rule with a caps label under it. No boxes around panels; fleet
  cards keep a hairline box so the cards separate in the grid.
- One mustard tag per screen, for the flight's state.
- Read-only: no buttons that act on a drone or an order anywhere.

## Components

Every component owns its loading, empty and error state, shown in place of its content.

| Component | Shows | States |
|---|---|---|
| `AppNav` | Band, wordmark, four page links | Current page underlined |
| `PageHeader` | Title, count or meta line, optional tag | — |
| `StateBox` | One shared box for loading (label plus skeleton lines), empty (one sentence) and error (alert icon, bold title, retry line) | `loading`, `empty`, `error` variants |
| `FleetGrid` | One `DroneCard` per row in `drones`, auto-fill columns of at least 300 px | Loading (skeleton cards), empty, error |
| `DroneCard` | Drone id (links to `/drones/[id]`), live status with age, mode, armed, battery with meter, GPS quality, trip state, open flight link with its start time | Online; offline (last values greyed, with a note); never flown; live loading; live unavailable (error box replaces the live fields, the open flight still shows); live field not reported |
| `LiveStatus` | Filled dot and `Online` with `Updated N s ago`, or hollow dot and `Offline` with `Last update N min ago` | Online, offline, loading |
| `BatteryValue` | Percent and a thin ink meter | Value, not reported |
| `GpsQuality` | Icon and word: `Good` (check), `Poor` (triangle, mustard), `Bad` (cross, red) | Three values, not reported |
| `FlightHeader` | Breadcrumb, `Flight <id>`, state tag, drone link, start and end times | Finished, in flight, end not observed (adds an explanation line) |
| `FlightPathMap` | Flown path, gaps in position as a dotted line, start and last position markers, the filed route of the linked delivery as a wide red wash, scale and north | Loading, empty, error |
| `FlightSummary` | Duration, max height, distance, battery start to end, battery used, samples, max speed, lowest voltage, worst GPS. A NULL value shows `—` | Loading, empty (open flight), error |
| `DeliveryLink` | `Delivery <id>` link, status, items, pickup to dropoff | Loading, empty (no linked order), error |
| `ModeTripTimeline` | Lanes on the flight's time axis: mode, trip state, gaps, message pins; then a legend for the two gap kinds and a list of every change with its time (the text view of the lanes) | Loading, empty, error. Segments too short for a label show none; the change list carries it |
| `TimeSeriesChart` | One shared inline-SVG line chart: y ticks, hairline grid, a 2 px line broken at gaps with dots at the break ends, gap bands, optional end labels, crosshair and tooltip on pointer | Loading, empty, error (owned by the chart group) |
| `FlightCharts` | Height, ground speed, battery, GPS accuracy, telemetry radio, all on one time axis, with the gap key in the panel header | Loading, empty, error |
| `MessageList` | Time since start, severity (icon and word) and text, newest last | Loading, empty, error |
| `SeverityLabel` | Severity 0 to 3 as red alert icon, 4 as mustard alert icon, 5 to 7 as info icon, always with the word | — |

### Chart notes

- Single-series charts are ink and carry no legend; the title names the series and unit.
- Telemetry radio has two series (ground and air) in red and mustard, validated with the
  dataviz palette checker (CVD separation 20.3, normal-vision 23.4; mustard is under 3:1
  on white, so both lines carry direct end labels and a legend).
- Margin (dB) and noise floor (dBm) are two plots on the same time axis, not one plot
  with two y-axes.
- Radio gaps are a solid light grey band; internet gaps are a grey 135° hatch. Both are
  named in a key and in the change list, so identity is never colour alone.
- Battery's y-axis runs 90 to 100 % so a 2 % change is visible; the other axes start at 0.

## Every string a user reads

Placeholders in angle brackets. `N` values use singular forms where N is 1
(`1 drone`, `1 message`).

### Shared

- `Packet`, `Fleet`, `Flights`, `Deliveries`, `Log`
- Error retry line: `Reload the page to try again.`
- Null value: `—`

### Fleet

- Title `Fleet`; count `<N> drones` / `1 drone` / `0 drones`
- Field labels: `Mode`, `Armed`, `Battery`, `GPS`, `Trip`, `Open flight`
- Status: `Online`, `Offline`, `Updated <N> s ago`, `Last update <N> min ago`
- Armed: `Yes`, `No`
- GPS: `Good`, `Poor`, `Bad`, `Not reported`
- Battery: `<N>%`, `Not reported`
- Mode: the flight controller's mode name as sent (`GUIDED`, `LAND`, `STABILIZE`, …)
- Trip state: `Idle`, `Starting`, `Uploading route`, `En route`, `Landing`, `Arrived`,
  `Holding`, `Returning`, `Failed`, `Pilot in control`
- Open flight: `<flight id>` link, `Started <hh:mm:ss> UTC`, `None`, `No flights yet`
- Offline note: `Values from the last update.`
- Live loading: `Loading live data…`
- Live error: `Live data unavailable.` / `The telemetry service did not respond. Trying again every second.`
- Page empty: `No drones yet. A drone shows up here after it sends its first update.`
- Page error: `Could not load the drones.`

### Flight

- Breadcrumb `Flights` / `<id>`; title `Flight <id>`
- Tags: `Finished`, `In flight`, `End not observed`
- Meta: `Drone <id> · Started <hh:mm:ss> UTC, <d Mon yyyy> · Ended <hh:mm:ss> UTC`;
  for an unobserved end `· Last update <hh:mm:ss> UTC`
- End not observed: `The data stopped before the drone was seen to land. The end time is the last update received, so the duration and the battery used may be short.`
- Panel labels: `Flown path`, `Summary`, `Delivery`, `Mode and trip`, `Over time`, `Messages`
- Map key: `Flown path`, `No position`, `Filed route, <order id>`; map labels
  `Start <m:ss>`, `Last position <m:ss>`, `No position, <m:ss> to <m:ss>`, `10 m`, `N`
- Summary labels: `Duration`, `Max height`, `Distance`, `Battery`, `Battery used`,
  `Samples`, `Max speed`, `Lowest voltage`, `Worst GPS`; values `<N> min <N> s`,
  `<N> m`, `<a> → <b> %`, `<N> mAh`, `<N>`
- Delivery: `Delivery <id>`, `<Status> · <qty> × <item>`, `<pickup> → <dropoff>`
- Timeline: `Time since the flight started`; lane labels `Mode`, `Trip`, `Gaps`, `Msgs`;
  segment labels `No data`, `Radio gap`, `Internet gap`
- Gap key: `Radio gap: the laptop had no link to the drone.`,
  `Internet gap: no updates reached the server.`; short form `Radio gap`, `Internet gap`
- Change list: `Mode <MODE>. Trip: <Trip state>.`, `Trip: <Trip state>.`,
  `Message: <text>.`, `Radio gap starts. Lasts <N> s.`, `Internet gap starts. Lasts <N> s.`,
  `Flight ends.`
- Chart titles: `Height` `m above takeoff`; `Ground speed` `m/s`; `Battery` `%`;
  `GPS accuracy` `m, lower is better`; `Telemetry radio` with `Ground`, `Air`,
  `Margin, signal over noise (dB)`, `Noise floor (dBm)`
- Tooltip: `<m:ss> · <hh:mm:ss> UTC`, `<Series> <value> <unit>`
- Messages: `<N> messages` / `1 message`; severities `Emergency`, `Alert`, `Critical`,
  `Error`, `Warning`, `Notice`, `Info`, `Debug`
- In flight: `See <drone> live`
- Loading: `Loading the path…`, `Loading the summary…`, `Loading the delivery…`,
  `Loading the timeline…`, `Loading the samples…`, `Loading messages…`
- Empty: `No position was recorded for this flight.`, `No positions recorded for this flight yet.`,
  `The summary is filled in when the flight ends.`, `No delivery linked to this flight.`,
  `No mode or trip changes recorded.`, `No samples for this flight yet.`,
  `No messages during this flight.`
- Error: `Could not load the flight path.`, `Could not load the summary.`,
  `Could not load the delivery.`, `Could not load the timeline.`,
  `Could not load the samples.`, `Could not load the messages.`
- Not found: `Flight not found`, `No flight has the id <id>.`, `See all flights`

## Open decisions

1. Time zone: UTC (as drawn) or the viewer's local time.
2. Offline drone card: show the last reported values greyed (as drawn) or hide them.
3. Summary fields the flight has no value for: show `—` (as drawn) or leave them out.
4. Ground and air radio colours: red and mustard (as drawn).
5. Pad ids (`qfc`, `uplace`) shown raw, or mapped to display names once a names source exists.
