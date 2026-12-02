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
  Likewise the `ord_1` flight plan says `length_m` 500, but its route has two points
  about 22 m apart. The delivery page shows the plan's own `length_m`.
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
- Headings: the page title is `h1`, panel labels are `h2` (styled as caps labels), chart
  titles are `h3`. On the fleet page each drone id is an `h2`.
- Error copy differs on purpose: live data is polled every second, so the fleet card's live
  error says it tries again by itself; history panels are loaded once, so they say
  `Reload the page to try again.`
- "Update" is the word for one telemetry report from the drone in running text
  (`Last update`, `no updates reached the server`, `No updates for this flight yet.`).
  The summary field label stays `Samples`.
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
- Telemetry radio has two series. Ground is a solid red line (`#b4432f`). Air is a dashed
  line in a darker mustard, `#b38228` (3.42:1 on white), used for chart lines and their
  legend key only; the brand mustard `#d3a13f` (2.35:1) stays for the tag. The pair passes
  the dataviz palette checker on white (CVD separation 10.4, normal vision 15.1, both
  at least 3:1). The dash, the legend and the end labels mean the two lines differ by
  more than colour.
- Margin (dB) and noise floor (dBm) are two plots on the same time axis, not one plot
  with two y-axes.
- Radio gaps are a solid light grey band; internet gaps are a grey 135° hatch. Both are
  named in a key and in the change list, so identity is never colour alone. Below 600 px
  wide a gap band is at least 8 px wide (it keeps its start; the radio gap sits above the
  internet gap where they overlap). At desktop width the bands are drawn to scale.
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
  `GPS accuracy` `m, lower is better`; `Telemetry radio` with
  `Ground is the laptop's radio. Air is the drone's radio. A higher margin is better.`,
  `Ground`, `Air`, `Margin, signal over noise (dB)`, `Noise floor (dBm)`
- Tooltip: `<m:ss> · <hh:mm:ss> UTC`, `<Series> <value> <unit>`
- Messages: `<N> messages` / `1 message`; severities `Emergency`, `Alert`, `Critical`,
  `Error`, `Warning`, `Notice`, `Info`, `Debug`
- In flight: `See <drone> live`
- Loading: `Loading the path…`, `Loading the summary…`, `Loading the delivery…`,
  `Loading the timeline…`, `Loading the samples…`, `Loading messages…`
- Empty: `No position was recorded for this flight.`, `No positions recorded for this flight yet.`,
  `The summary is filled in when the flight ends.`, `No delivery linked to this flight.`,
  `No mode or trip changes recorded.`, `No updates for this flight yet.`,
  `No messages during this flight.`
- Error: `Could not load the flight path.`, `Could not load the summary.`,
  `Could not load the delivery.`, `Could not load the timeline.`,
  `Could not load the samples.`, `Could not load the messages.`
- Not found: `Flight not found`, `No flight has the id <id>.`, `See all flights`

## Assistive text

Every `aria-label` and `title` string in the two mockups. `<id>` and `<…>` vary with the data.

- Page titles (`<title>`): `Fleet`, `Flight <id>`
- Nav: `Main`
- Fleet: `Drones` (card grid), `Drone <id>` (each card)
- Flight panels: `Flown path`, `Summary`, `Delivery`, `Mode and trip`, `Over time`, `Messages`
- Map: `Flown path and filed route, schematic` (the built map uses `Flown path and filed route`)
- Charts: `Height, m, over the flight`, `Ground speed, m/s, over the flight`,
  `Battery, %, over the flight`, `GPS accuracy, m, over the flight`,
  `Telemetry radio margin, dB, over the flight`, `Telemetry radio noise, dBm, over the flight`
- Change list: `Changes during the flight`
- Timeline segment titles: the segment's own label (`GUIDED`, `LAND`, `Uploading route`,
  `En route`, `Landing`, `No data`, `Radio gap`, `Internet gap`)
- Message pin titles: `<m:ss> <message text>` (`0:00 Fence enabled`, `0:05 GPS glitch`)

## Summary formats not shown with a value

The seed has no value for these three fields, so the mockups show `—`. With a value:

| Field | Format | Example |
|---|---|---|
| `Max speed` | m/s, one decimal, with the unit | `5.0 m/s` |
| `Lowest voltage` | volts, one decimal, with the unit | `23.1 V` |
| `Worst GPS` | the GPS field's words | `Good`, `Poor`, `Bad` |

## Order status names

For the delivery pages and the flight page's delivery panel.

| Status | Shown as |
|---|---|
| `placed` | `Placed` |
| `accepted` | `Accepted` |
| `picked_up` | `Picked up` |
| `loaded` | `Loaded` |
| `in_flight` | `In flight` |
| `delivered` | `Delivered` |
| `failed` | `Failed` |
| `cancelled` | `Cancelled` |

An order with a deletion time also carries the label `Deleted`.

## Pages without a mockup

Same voice and components as the two mockups: `PageHeader`, a panel per section, a table
with caps column labels, status names from the table above, and `StateBox` loading, empty
and error states with the shared error copy (`Could not load the <thing>.` /
`Reload the page to try again.`). Lists are newest first.

### Flights (`/flights`)

- Title `Flights`
- Columns: `Start`, `Drone`, `Duration`, `Max height`, `Distance`, `Battery used`, `Delivery`, `End`.
  `End` shows `Observed`, `Not observed` or `In flight`
- Filters: `Drone`, `From`, `To`
- Empty `No flights yet.`; filtered empty `No flights match these filters.`
- Paging `Older flights`
- Loading `Loading flights…`; error `Could not load the flights.`

### Deliveries (`/deliveries`)

- Title `Deliveries`
- Columns: `Created`, `Items`, `Route`, `Status`, `Drone`, `Total time`
- Filter: `Status`
- Empty `No deliveries yet.`; filtered empty `No deliveries match this status.`
- Paging `Older deliveries`
- Loading `Loading deliveries…`; error `Could not load the deliveries.`

### Delivery (`/deliveries/[id]`)

- Title `Delivery <id>`, with the status as the tag and `Deleted` when the order has a deletion time
- Panels: `Steps`, `Plan and flight`, `Route`, `Command steps`
- Plan and flight rows: `Planned length`, `Flown distance`, `Planned time`, `Flight time`
- No flight: `No flight is linked to this delivery yet.`
- Failed or cancelled: `Reason` with the order's reason text
- Not found: `Delivery not found`, `No delivery has the id <id>.`, `See all deliveries`

### Log (`/log`)

- Title `Log`
- Columns: `Time`, `Drone`, `Kind`, `Severity`, `Message`
- Kinds: `Message`, `Command`
- Filters: `Drone`, `Severity`, `From`, `To`; severity options `All`, `Warning and worse`, `Critical and worse`
- Empty `No log entries yet.`; filtered empty `No log entries match these filters.`
- Paging `Older entries`
- Loading `Loading the log…`; error `Could not load the log.`

### Drone (`/drones/[id]`)

- Title: the drone id, with `LiveStatus` beside it
- Panels: `Position`, `Battery`, `GPS`, `Pilot radio`, `Telemetry radio`, `Trip`, `Recent messages`
- Link to the open flight: `See the open flight`
- Live states as on the fleet card (`Loading live data…`, `Live data unavailable.`)
- Not found: `Drone not found`, `No drone has the id <id>.`, `See the fleet`

### Strings added after the review of this list

These fill states the list above left open. Tanner has not seen them yet; they
are in the final report for his review.

- **Flights list.** A flight that is still in progress shows `—` in Duration,
  Max height, Distance and Battery used. The Delivery cell is the linked
  delivery's id, or `—`.
- **Delivery page.** Loading: `Loading the delivery…`. Error: `Could not load
  the delivery.` with `Reload the page to try again.` Steps with no events:
  `No steps recorded.` No plan: `No plan was filed for this delivery.` No
  route: `No route was filed for this delivery.` No command: `No command was
  sent for this delivery.`
- **Drone page.** Recent messages with none: `No recent messages.` With no
  open flight, the link reads `See the last flight`, and a drone that has
  never flown shows `No flights yet.` The live panels use the fleet card's
  loading and error strings.
- **Log.** A command row shows `—` under Severity. Its Message cell is the
  action, the pad when there is one, a colon and the status: `goto uplace:
  done`, `hold: accepted`. A reason follows in brackets: `goto uplace: failed
  (battery under 60%)`.

- **Offline age.** `Last update <N> s ago` under a minute, `<N> min ago`
  under an hour, `<N> h ago` under two days, then `<N> days ago`.
- **Flight page, delivery panel.** A deleted order shows the tag `Deleted`
  after the `Delivery <id>` link, in the page header's tag style.
- **Map.** The zoom buttons keep the map library's own labels, `Zoom in` and
  `Zoom out`. The attribution reads `© OpenStreetMap contributors` only. A
  flight with no filed route names its map `Flown path`.

#### Drone page fields

The drone page has no mockup, so its field labels are listed here. Values come
from the live state. A field the drone did not report shows `Not reported`.

| Panel | Label | Value |
|---|---|---|
| `Position` | map key | `Position`, `Home`, `Flown path` |
| `Position` | `Height` | `<N.N> m` |
| `Position` | `Heading` | `<N>°` |
| `Battery` | `Charge` | `<N>%` with the meter |
| `Battery` | `Voltage` | `<N.N> V` |
| `Battery` | `Current` | `<N.N> A` |
| `Battery` | `Time left` | `<N> min` |
| `GPS` | `Quality` | `Good`, `Poor`, `Bad` |
| `GPS` | `Satellites` | `<N>` |
| `GPS` | `Accuracy` | `<N.N> m` |
| `Pilot radio` | `Link` | `Connected`, `Lost` |
| `Pilot radio` | `Signal` | `<N> of 254`; a value of 255 means no reading and shows `Not reported` |
| `Pilot radio` | `Kill switch` | `On`, `Off` |
| `Pilot radio` | `Backend control` | `Allowed`, `Not allowed` |
| `Telemetry radio` | `Ground`, `Air` | `Margin <N.N> dB`, `Noise floor <N> dBm` |
| `Trip` | `Mode` | the mode name as sent |
| `Trip` | `Armed` | `Yes`, `No` |
| `Trip` | `State` | the trip state names from the fleet card |
| `Trip` | `From`, `To` | the pad names as sent |
| `Trip` | `Progress` | `<N>%` |
| `Trip` | `Reason` | the reason as sent, shown only when there is one |
| `Trip` | `Fly to point` | `Idle`, `Starting`, `Taking off`, `En route`, `Landing`, `Arrived`, `Failed`, `Stopped`; any other state as sent |

- The `Telemetry radio` panel carries the flight page's line: `Ground is the
  laptop's radio. Air is the drone's radio. A higher margin is better.`
- The map shows the drone's position as a dot with a heading tick, home as a
  hollow dot, and the path of the open flight, or of the last flight when
  none is open. Its accessible name is `Position, home and flown path`. With
  no position: `No position reported.`
- `Recent messages` rows: time as `<hh:mm:ss> UTC`, the severity name, the text.
  Newest first, with the count `<N> messages` / `1 message` beside the label.
- When the telemetry service does not answer, the page shows one `Live data
  unavailable.` box under the title, not one per panel. The panels keep the
  last values received, greyed, with `Values from the last update.` Before any
  value has arrived, only the box and the map show.
- The map reuses the flight map's `Loading the path…` and `Could not load the
  flight path.`, and adds `No position` to its key when the path has a gap. A
  failed path still leaves the live position and home on the map.
- Not-found pages use their heading as the page title: `Drone not found`,
  `Flight not found`, `Delivery not found`.

#### Lists, the flight page and the delivery page

- **List filters.** A form with the page's filter fields, an `Apply` button,
  and a `Clear` link when a filter is set. `Drone` and `Status` start with
  `All`. `From` and `To` are UTC dates, and `To` includes that day. A filter
  value the page cannot read is ignored.
- **List cells.** A time reads `<d Mon yyyy>, <hh:mm:ss> UTC`. A drone, flight
  or delivery id is a link to its page. An empty cell shows `—`.
- **Deliveries list.** `Items` reads `<qty> × <item>`, with a comma between
  items. `Route` reads `<pickup> → <dropoff>`. `Status` is the status name,
  with the tag `Deleted` for a deleted order. `Total time` is the time from
  the order being placed to its last step, shown once the order is delivered,
  failed or cancelled, and `—` before that.
- **Flight page, long flight.** `This flight has more than 20,000 samples. The
  path and the charts show the first 20,000.`
- **Delivery page.** Under the title: `<qty> × <item> · <pickup> → <dropoff> ·
  Created <hh:mm:ss> UTC, <d Mon yyyy>`, then `Drone <id>` as a link when the
  order has a drone.
  - `Steps` columns: `Step`, `Time`, `After the step before`. The step is the
    order status name, the time reads `<hh:mm:ss> UTC`, and the last column is
    a duration (`12 s`, `1 min 5 s`), with `—` on the first row.
  - `Plan and flight` adds the link `Flight <id>` above its rows.
  - `Route` map key: `Filed route`, `Flown path`, and `No position` when the
    path has a gap. The map is named `Filed route and flown path`.
  - `Command steps` rows: `<hh:mm:ss> UTC`, then the same sentence as the log's
    command rows.
- **Command step words**, used in the log and on the delivery page:

| Status | Shown as |
|---|---|
| `queued` | `queued` |
| `delivered` | `sent to the laptop` |
| `accepted` | `accepted` |
| `rejected` | `rejected` |
| `in_progress` | `in progress` |
| `holding` | `holding` |
| `returning` | `returning` |
| `done` | `done` |
| `failed` | `failed` |
| `stopped_by_pilot` | `stopped by the pilot` |
| `expired` | `expired` |
| `superseded` | `replaced by a newer command` |

  A status not in this table is shown as sent.

Open wording note: the Over time panel says `Loading the samples…` and `Could
not load the samples.` while its empty state says `No updates for this flight
yet.` The first two are as approved and are left unchanged.

## Approved choices

Approved by Tanner as drawn:

1. Times in UTC.
2. Offline drone card shows the last reported values greyed, with `Values from the last update.`
3. Summary fields with no value show `—`.
4. Telemetry radio as two stacked plots (margin, noise floor), ground solid red, air dashed dark mustard.
5. Pad ids (`qfc`, `uplace`) shown raw.
6. Timeline lane label `Msgs`.
