# IVM•LOGIC — Incident & Vendor Management • L.O.G.I.C.
**Live Operations, Governance, Incidents & Calendar** · Streamlit + MongoDB Atlas (single Python file)

IM•LOGIC is the PET Station app (case entry, auto-assignment, checklists, reminders, shift schedule, hand-overs,
reports, profiles, theme) turned into a **multi-station** incident tool, with the station / SLA behaviour and alerts of OVR-VW.

```
Browser ── Streamlit page ── component (web/im_logic.html + web/shim.js)
                │
        streamlit_app.py  ──►  MongoDB Atlas (database "im_logic")
```

## Run
```bash
pip install -r requirements.txt
cp .env.example .env          # set MONGODB_URI / MONGODB_PASSWORD (database name defaults to im_logic)
streamlit run streamlit_app.py
```
Streamlit Community Cloud: same values in App settings → Secrets (see `.streamlit/secrets.toml.example`).

## Stations
| Station | Default SLA |
|---|---|
| WFM | 15 min |
| CARE | 15 min |
| PSE | 30 min |
| ARCH | 30 min |
| PET | 45 min |
| SUPPLY CHAIN | 30 min |
| FULFILLMENT | 120 min |

* **Station tiles** (dashboard, under the stat cards): open cases per station with *On / Near / Past* SLA counts (and *⏸ n* for cases on Customer Hold). Click a
  tile to show only that station's cases (click again, or the chip beside the case count, to show all).
* **Cases table:** new *Station* and *Station SLA* columns. The live clock shows the time in the current station
  with a green check, amber / red “!” or a blinking red triangle (breached). Search also matches the station.
* **Dashboard tiles:** the Total / Active / Due Reminders / Completed tiles are compact one-line tiles above the station tiles.
* **New cases always start in WFM** (Add Case and bulk upload). They are auto-assigned exactly as in PET: to an available
  incident manager on shift by the uploaded shift schedule and status (round robin, queue, hand-overs at EOS).
* **Case window order:** status bar → incident manager (owner) → Case Information + Transfer → **PET Station lookup** →
  Case Details → **Station & SLA** → Work / Part Orders → Revisit → Checklists → Case History.
* **Station owners:** inside Station & SLA, one name field per station — *WFM on duty*, *CARE case owner*, *PSE case
  owner*, *ARCH case owner*, … — suggested from the shift schedule and names used before, saved when you leave the field and written to the
  case history. The current station's field pulses amber until it is filled. The name shows under the station in the
  cases table, in the station history, in SLA pop-ups, as `{stowner}` in templates and as *Station Owners* in reports.
* **Station & SLA card:** current station, live time in station,
  remaining time, progress bar with the 60 % / 80 % / 100 % marks, **Transfer to <next station>** — no drop-down: a case
  always moves to the next station in the fixed order **WFM › CARE › PSE › ARCH › PET › SUPPLY CHAIN › FULFILLMENT** (FULFILLMENT
  is the last; the case is closed from there) — with an optional hand-off note and template, and a **station history** (entered, exited, duration, SLA, Met / Missed, who moved it).
  Moving restarts the clock at 00:00:00; closing stops it; reopening starts a new stay in the same station.
* **Alerts (from OVR-VW):** each stay alerts once at the warning (60 %), critical (80 %) and breached (100 %) levels.
  The station tile glows with a blinking “!” until it is clicked. A pop-up with *View Case* / *Acknowledge* goes to the
  case owner and to managers / the coordinator on duty (high-priority cases by default; can be every case, breaches
  only, or off). The level is written to the case history. As in PET, only alerts that happen while a screen is open
  are shown (nothing old is replayed after a refresh). Sound: Settings → 🔔 Alerts → *Station SLA alert*.
* **Settings → ⏱ Stations & SLA** (manager / coordinator): SLA minutes per station, warning / critical %, pop-up
  mode, tile glow, plus live numbers per station (open, breached, finished stays, SLA met %, average
  time in station). Stored in `config/stations`.
* **Reports:** report builder columns *Current Station*, *Time in Current Station*, *Station SLA (min)*,
  *Station SLA Status* and *Station History*, plus a *Duration* column per station (e.g. *PSE Duration*) and
  *Total Station Time* and *At Risk to Miss*.
* **SLA report** (Settings › Reports › ⏱ SLA report): uses the same period / account / case type / status filters as the
  other reports. On screen: a station summary (SLA, cases, finished visits, met, missed, met %, average and longest time,
  in station now, breached now) and the per-station duration of every case (time in each station; Customer Hold time is
  not counted; repeat visits to a station are added up; stations skipped by a troubleshooting-only case show as skipped).
  **⬇ Download SLA Excel Report** saves `IM_SLA_Report_<from>_to_<to>.xlsx` with three sheets: *SLA Summary*,
  *Per-Station Duration* (a duration and SLA result column for every station, total station time, stations missed) and
  *Station Visits* (every visit: entered, left, duration, Customer Hold pause, SLA, result, moved by). Durations are Excel
  times (`[h]:mm:ss`) so they can be summed and averaged.
  * **At risk to miss:** a case still in its station that is past the warning threshold (Stations & SLA › warning %) but
    not yet past the SLA. Shown as a column in the station summary (count per station) and per case (station, % of SLA
    used, time left), and in the Excel sheets and the report builder (*At Risk to Miss*).
  * **Excel formatting and charts:** the first sheet, *Visual Summary*, has KPI tiles (cases, finished visits, met %,
    missed, at risk to miss, breached now) and five charts: overall met vs missed, met vs missed by station, met % by
    station, average time vs SLA, and open cases per station (within SLA / at risk / breached). The charts are drawn in
    the browser and saved into the workbook as pictures. The other sheets have coloured tabs, frozen headers, filters,
    an all-stations total row, colour-coded results (green met, orange at risk, red missed/breached, grey skipped) and
    landscape print setup with page numbers.
* **Troubleshooting only** (tick box in the Station & SLA card, case field `tso`): when such a case is transferred from
  PSE it goes straight to FULFILLMENT, skipping ARCH, PET and SUPPLY CHAIN. The tick, and the stations skipped on the
  transfer, are written to the case history. Unticked, the case follows the normal order.

Case fields added: `station`, `stAt` (entered current station), `stEnd` (clock stopped at close), `stH` (finished stays,
with `p` = time on hold), `stO` (station owners), `petRef` (linked PET case), `stP` (time on hold in the current station),
`hold` (Customer Hold: linked checklist item and when the hold started), `petChk` (PET checklist, view only). Older cases without a station are shown in WFM, timed from when they
were received.

## Case status
The case status list starts with **Ongoing, Pending, Monitoring, Customer Hold**, followed by PET's statuses (FE Name,
Tracking Number, Service Window, Scheduled, TR2, Resolved, Canceled; CSR only cases: Ordered, Escalated, Shipped,
Delivered). The status shows as a coloured badge in the cases table, can be filtered, and appears in reports and the bulk
case template.

### Customer Hold
* Choosing **Customer Hold** opens a pop-up that links the hold to a checklist item with an alarm: either an open item
  that already has a future alarm, or a new checklist item with its alarm time (plus an optional reason).
* From then the **station clock stops** (time in station and remaining time freeze, no SLA alerts). The table shows
  *⏸ Paused · resumes <time>*, the Station & SLA card shows the hold with a **Resume now** button, and the checklist item
  is tagged *Customer Hold alarm*.
* When that alarm goes off, the status goes back to **Ongoing** by itself and the clock runs again. The alarm still rings
  as a normal reminder for the owner.
* Choosing another status, removing the alarm or deleting the item ends the hold at once. A transfer while on hold keeps
  the case paused in the next station until the alarm. Closing ends the hold.
* The time on hold is kept (case history, station history *“on hold, not counted”*) and is never counted against the
  station SLA (Met / Missed, SLA met %, average time in station).

## PET Station lookup
In the case window, **PET Station lookup** searches the PET Station (PAT) database by case number, SFDC Case ID or RITM
(the search box starts with the case number). Every matching PET case is listed (case, account, SFDC / RITM, severity /
status, PET owner, open / closed, received); **Use this case** copies everything from the PET case into the IM•LOGIC case —
case type, Aruba / AT&T numbers, SFDC IDs, RITM, severity, case status, model, lift, Cabling/HOD, account, store, the
**maintenance window and its updates**, **part ordered / part delivered / CE arrival dates**, CSR only, work / part
orders, revisit, SLA / delay reason, high priority, and the **PET checklist with its alarms — view only**. The PET
checklist is shown inside the PET Station lookup card (done / open, *PET required*, alarm time, acknowledged by and the
PET documentation). It is kept apart from the IM checklist (`petChk`): **PET alarms never ring in IM•LOGIC**, never count
as due reminders, never block closing and cannot be ticked or acknowledged here; a refresh updates the list. IM's own
checklist items, the owner and the stations are not touched. An empty
PET status never clears the IM status, and a case on Customer Hold keeps that status until its alarm. The case keeps the link (PET owner, PET status, PET checklist progress); **Refresh
from PET** copies the latest values again, and a linked open case refreshes by itself when it is opened (at most every
2 minutes; only changes are written to the history).

The search runs on the server, read-only (only the PET `cases` collection is read, nothing is written):

| Setting | Default |
|---|---|
| `PET_MONGODB_URI` | the same connection string as IM•LOGIC (`MONGODB_URI`) |
| `PET_MONGODB_PASSWORD` | fills `<db_password>` in `PET_MONGODB_URI`; default `MONGODB_PASSWORD` |
| `PET_MONGODB_DB` | `pet_station` |

If PET runs on the same Atlas cluster with its default database name, nothing needs to be set. The Atlas database user
must be allowed to read the PET database.

## Roles
| Role in the shift schedule | Who | Access |
|---|---|---|
| **Incident Manager** | the team on the schedule (PET's "Support") | handles cases (auto-assigned when on shift and available) |
| **IM Manager** | Jeff Bote, and anyone set to IM Manager | full manager access, receives no cases |
| **Incident Manager** (full access) | June John Cruz | on the shift schedule and **receives cases** like every incident manager, except while he is the **Incident Manager POC**; has the same access as the IM Manager (settings, profiles, reports, login page, all alerts). If the uploaded schedule leaves him out he is kept on it as OFF (no cases until a shift is set) |
| **IM Developer** | Arianne Escabillas | the same developer access she has in PET |

An uploaded schedule with a Role / Position column reads "Incident Manager" as an incident manager and any other
"manager" as IM Manager; with no role column everyone is an Incident Manager.

## File names
Every download starts with `IM_`: `IM_Weekly_Report_…`, `IM_<report name>_…`, `IM_Daily_Report_…`,
`IM_Agent_Productivity_…`, `IM_All_Data_…`, `IM_Shift_Schedule_<month>.xlsx`, and the templates
`IM_Shift_Schedule_Template.xlsx` (repo file `templates/IM_Shift_Schedule_Template.xlsx`, sheet "IM Team"),
`IM_Bulk_Case_Entry_Template.xlsx` and `IM_Account_Names_Template.xlsx`.

## Incident Manager POC
PET's *coordinator on duty* is kept and renamed **Incident Manager POC** (same behaviour): a manager / coordinator picks
the POC in the Incident Managers & Status panel; the POC gets every alert (including station SLA pop-ups), receives no
cases, shows as *Unavailable · IM POC*, and approves or rejects manual case transfers.

## Templates
* **Settings → 🧩 Templates:** add, edit, duplicate and delete templates of any type — *Activity log, Acknowledgement,
  Station transfer, Revisit, Closing, Announcement, General* — optionally for one station only. Everyone can see them;
  managers / coordinators change them. Stored in `config/atpl` (starter templates are shown until the first save).
* Placeholders filled in when used: `{case} {account} {owner} {station} {sla} {elapsed} {sev} {status} {me} {date} {time}`.
* **Insert template pop-up:** **📋 Insert template…** opens a window listing every template (search box, type filter,
  the type that fits the box shown first). Click one to see the saved template and, below it, the text filled in for this
  case; edit that text freely (*Reset to template* undoes the edits), then **Insert**. Editing here changes only the text
  being inserted, not the saved template (that is done in Settings → Templates).
* **Where:** every place an update is written in a case has **📋 Insert template…**: the new
  **Log an update** box under Case History (writes an *Activity update* entry), the station hand-off note, the
  acknowledge / reminder documentation and the revisit documentation. Inserting into a box that already has text adds
  the template below it.

## Login page & profile
The PET team photos are gone. The login page shows a neutral IM•LOGIC picture with a seat at every former face
position, so claiming a seat, passwords, sign-up and email sign-in work exactly as before. The IM Manager, June John
Cruz, Arianne Escabillas and the Director keep their fixed seats; every other seat is open. Replace the picture with your
team's photo in **Settings → 🎨 Theme → Login page (DIY)** (picture + face boxes) and manage people in **Settings → 👤 Profiles**.

## Dec 22 (e): Built on the last working update (Dec 16 b); updates are now actually served

**Base.** This package starts from the IVM-LOGIC zip of the seasonal-voice update (Dec 16 b) that was sent back. Its page is the same as the one every later update was built on (two blank lines apart), so all updates since then apply to it unchanged: On Hold – Handed over to India IM, no automatic hand-over at EOS, ⇄ Transfer cases for everyone without approval (the POC can receive cases), one pop-up per new owner, case status on the Severity line, a case moved by hand stays with its new owner until that person's EOS, the start-up guard, the save warning, and the saved-or-not check for manual transfers and the POC on duty (Dec 22 d).

**The bug behind "it still goes back".** `streamlit_app.py` built the page once per server process and kept it in `st.cache_resource`, and `.streamlit/config.toml` turns file watching off. An update that replaced `web/im_logic.html` was therefore never served while the app kept running (the keep-awake job keeps it running): screens went on running an older page, with the older transfer code, even after each update. That is also why transfer requests waiting for approval still appeared.

**Fixed.** The cached page is keyed by the size and modification time of `web/im_logic.html` and `web/shim.js` (`_page_sig()`, 2 small changes in `streamlit_app.py`; nothing else in the server changed). When those files change, the next run builds and serves the new page, and open pages reload themselves when idle, exactly as they already did after a reboot.

**One reboot is still needed now** (Streamlit: Manage app → ⋮ → Reboot app), because the server running today has the old code in memory. After that, page updates are served by themselves. In the app, Settings shows **Version Dec 22 (e)**.

**Unchanged:** `web/shim.js` and `.streamlit/config.toml` (byte for byte), realtime updates, saving, attendance log-in and alerts.

## Dec 22 (d): Manual transfers and the POC on duty check that they were saved

**Rechecked for conflicts with the removed automatic hand-over.** Nothing left from it moves a case back or changes the POC: the old hand-over is switched off (`HOQ_AUTO=false`, `XFER_APPROVAL=false`), and the end-of-shift check keeps a case moved by hand with its new owner until that person's EOS. The POC-on-duty code is identical to Dec 16 b (only the drop-down writes `config/cod`). So the change was made on screen, but its save was lost before it reached the database. An approved request is saved in two steps (the request, then the approval), which is why it still came through.

**Fixed.** After ⇄ Transfer cases, the case window's Transfer, or a change of the Incident Manager POC, the page reads the saved copy back from the database after 4, 12 and 30 seconds:
- if the change is there, nothing happens;
- if it is not, the change is sent again (and shown again, if this screen had taken the old copy back);
- if it still is not saved after the last try, a message says which case (or the POC) was not saved, and what the database has;
- a newer change by someone else (another transfer, an end-of-shift move) is respected, never undone.

**Checked** with the test server set to lose the first saves (`tests/live_transfer_ui.js`, real clicks): all three transfers and the POC were saved again by the check, and are there after a refresh and on a new screen.

**Changed:** the page only (`tools/dec22d_patch.py`); Settings now shows **Version Dec 22 (d)**. **Unchanged:** `streamlit_app.py`, `web/shim.js`, `.streamlit/config.toml` (byte for byte), the "could not start" box, saving, realtime updates, attendance and alerts.

## Dec 22 (c): Manual transfers and the POC on duty: the server must serve the new page

**What was checked.** With real clicks (⇄ Transfer cases → tick → Transfer to → Transfer; the case window's Transfer; the Incident Manager POC drop-down), on two screens, then a refresh and a new screen (`tests/live_transfer_ui.js`): the new owners, the transfer in the case history and the POC on duty are all kept. No code left over from the removed automatic hand-over moves them back: it is switched off (`HOQ_AUTO=false`, `XFER_APPROVAL=false`), and the end-of-shift check keeps a case moved by hand with its new owner until that person's EOS.

**Why it can still go back on your screens.** `streamlit_app.py` builds the page once per server process and keeps it (`_frontend`, cached). Since Dec 21 (b) only `web/im_logic.html` changed in each update, so a running app keeps serving the page it built when it last started, until it is rebooted. A sign of this: transfer requests waiting for approval still appear. The current page cannot create them any more (no approval since Dec 21 c), so those screens are running an older page.

**What to do after uploading this update.** Streamlit Community Cloud → your app → **Manage app → ⋮ → Reboot app**. Then refresh every open screen once. In the app, **Settings** shows **Version Dec 22 (c)** under the title: a screen that does not show it is still on an older page.

**Changed:** the version label in Settings (`tools/dec22c_patch.py`) and the new test `tests/live_transfer_ui.js`. **Unchanged:** `streamlit_app.py`, `web/shim.js`, `.streamlit/config.toml` (byte for byte), the "could not start" box, saving, realtime updates, attendance and alerts.

## Dec 22 (b): Saving checked against the seasonal-voice update (Dec 16 b); clear warning when saves are refused

**Compared with Dec 16 b.** The server (`streamlit_app.py`), the connection script (`web/shim.js`) and `.streamlit/config.toml` are byte for byte the Dec 16 b files. The page's saving code (`queueSave`, the list of saved fields, the write queue, the cached first copy) is the same as Dec 16 b; the only additions are new saved fields. So the code that writes to MongoDB has not changed since the last working version.

**What does make everything go back on refresh.** When MongoDB answers but refuses changes (for example, the free Atlas tier is full at 512 MB, or the database user is read-only), every change is held in the browser and retried. The small badge at the bottom-left says "⏳ Reconnecting to the database…", which looks like a short outage. A refresh then drops the held changes and the page shows the last saved state. This was reproduced with the test server: every refused edit and the case history were gone after a refresh, exactly as reported.

**Changes.**
- When saves have been held back for about 2 minutes, a red banner at the top says that changes are not reaching the database and asks not to refresh. A refresh during that time asks for confirmation first.
- A case transferred by hand from the Queue now also carries the manual-transfer mark (`credit.manTo`) that every screen understands, including any screen still open on an older version.

**What to check in MongoDB Atlas.** Cluster → Metrics or Collections: storage used (the free M0 tier stops accepting writes at 512 MB). Database Access: the app's user needs "Read and write to any database" (or readWrite on the app's database). In the app's sidebar, "Show document counts" shows how much is stored.

**Unchanged:** `streamlit_app.py`, `web/shim.js`, `.streamlit/config.toml`, the "could not start" box, saving, realtime updates, attendance and alerts. The page was changed with `tools/dec22b_patch.py`.

## Dec 22: A transferred case is saved and stays with its new owner

**What went wrong.** After a transfer by hand the case went back to the Queue. The note that keeps a hand-moved case with its new owner until that person's end of shift (`mh`, Dec 21 d) was kept only on the screen that made the transfer; it was never saved. The screen that runs the end-of-shift check for everyone did not have it, so it moved the case back to the Queue. This happened when the new owner was on shift but not signed in yet, or the case had no owner before it went to the Queue.

**Fixed.**
- `mh` is saved with the case like every other field, so every screen respects it.
- A case moved by hand to someone who is not on the shift schedule (so there is no end of shift to wait for) stays with them until someone moves it.
- The case still goes to the Queue at the new owner's own end of shift.

**Checked live** with two screens and the test server (`tests/live_transfer.js`):
- After ⇄ Transfer cases and the case window's Transfer, the other screen sees the new owner.
- After a refresh the cases are still with the new owner, and the transfer is in the case history.
- A screen opened afterwards shows the same.
- A case moved to someone on shift who has not signed in yet stays with them, even while another screen runs the end-of-shift check.

**Unchanged:** the start-up files (`streamlit_app.py`, `web/shim.js`, `.streamlit/config.toml`, byte for byte), the "could not start" box, saving, realtime updates, attendance and alerts. The page was changed with `tools/dec22_patch.py`.

## Dec 21 (c): Anyone transfers cases, no approval, the POC included

- **No approval.** Anyone can transfer cases straight away: agents, the Incident Manager POC and managers alike.
- **One button for everyone:** ⇄ Transfer cases (above the case list):
  1. Tick one or many open cases, anyone's. There are shortcuts: "Select all on this page", and "☑ Select the N cases in the Queue" for the cases left in the Queue after an end of shift.
  2. Choose **Transfer to**: a person, or "Next available agent (for each case)".
  3. Click **Transfer N case(s)**.
- **The POC can receive cases.** The Incident Manager POC is in the "Transfer to" list and in the case window's list, marked "(Incident Manager POC)".
- **One pop-up per new owner,** listing all their cases ("3 cases transferred to you").
- **Old requests:** a transfer request that was still waiting from before is closed when its case is transferred.
- **The case window:** its Transfer moves the case at once too.
- **The case stays until the new owner's end of shift.** A transferred case stays with its new owner until that person reaches their own end of shift, and only then goes back to the Queue. This holds even for someone whose shift has not started yet, for the POC, and for a case that came from the Queue with no owner history (each transfer by hand is recorded on the case for this, `mh`; `tools/dec21d_patch.py`). Someone else's end of shift does not move it.
- **Unchanged:** the Dec 21 (b) start-up code (the "could not start" box), the server, the connection and its settings, saving, realtime updates, attendance and alerts.
- **For testing only:** the approval flow is still in the code but switched off. Only the older automated tests (`feature_checks.js`, `dec19.js`) switch it on, to keep checking it. There is no setting for it in the app.

The page was changed with `tools/dec21c_patch.py`. Tests: `tests/dec21.js`.

## Dec 21 (b): Back to the Dec 16 (b) start-up; a box instead of a blank page

I compared everything that changed since Dec 16 (b), the last version that opened for you.

- **Server and connection (`streamlit_app.py`, `web/shim.js`, `.streamlit/config.toml`):** these are now **exactly as in Dec 16 (b)**. The Dec 19 (c) and Dec 21 start-up changes are taken out: the compressed first copy of the data (`bootz`), the unpacking in the browser, and the websocket compression setting. They were the only changes to how the app starts and connects. The first copy of the data is sent the way it was before.
- **The page (`web/im_logic.html`):** it keeps the features asked for since then:
  - "On Hold - Handed over to India IM" (Dec 19);
  - ⇄ Assign cases for the IM on duty, with one pop-up per new owner (Dec 19 b);
  - Case status on the Severity line (Dec 19 c).

  These were checked against a copy of the Dec 16 (b) page rebuilt from it. Both parse the same way (same JavaScript level). With 1,500 cases and an end of shift for 10 agents, drawing and the EOS check take the same time in both. A signed-in manager and agent open normally with 1,000 cases. The full test suite gives the same results.
- **New: a start-up guard.** If the page ever fails to start (a script error while loading, or it never gets going), it shows a box, "IVM•LOGIC could not start", with the reason and a **Try again** button, instead of a blank page. A screenshot of that box shows exactly what went wrong. Once the app is running, the guard does nothing (`tools/dec21b_patch.py`).
- **If the page stays white with no box,** the page never reached the browser. That means Streamlit itself is not serving it: the app is asleep or restarting on Streamlit Community Cloud, the deployment failed, or the database connection is down. The Streamlit app's logs (Manage app) show which.

## Dec 19 (c): Case status on the Severity line; faster opening

**Case window:** "Case status" now sits on the same line as Severity: High priority · Case ID · Severity · Case status. A long status is cut with "…" (the full status shows when you hover). On a phone the row still wraps.

**Why opening was slow, and what changed.**
- **The page itself** opens in about half a second; once open, the app uses very little processor time.
- **The first answer from the server was the slow part.** It carries a copy of all the data (up to the newest 1,000 cases with their history, activity, schedules and so on), and it was sent as plain text over Streamlit's connection. In a test with 1,000 cases it was **5.8 MB**.
- **That copy is now compressed** on the server (gzip) and unpacked in the browser: 5.8 MB became 0.17 MB in that test. Real data usually shrinks about 10 times. A copy under 200 KB, and a browser without the unpacking feature, work exactly as before. If unpacking fails, the app reads the data the normal way.
- **Every message is compressed too:** `.streamlit/config.toml` turns on `enableWebsocketCompression`, so every later message between the browser and the server is also compressed.
- **Unchanged:** the data, saving, realtime updates, attendance and alerts. The browser still keeps its own copy, so later openings start at once.

Changed files: `web/im_logic.html` (`tools/dec19c_patch.py`), `streamlit_app.py`, `web/shim.js` and `.streamlit/config.toml` (`tools/dec19c_speed_patch.py`).

## Dec 19 (b): The IM on duty assigns several cases at once (no Hand-over queue panel)

- **No panel:** the #hand-over-queue panel above the list is gone. At EOS an agent's open cases still go to the **Queue** (owner "Queue"). They are not dealt out automatically, and they show in the case list. The Queue strip says they are waiting for the IM on duty.
- **The IM on duty assigns them:** the button above the case list reads **⇄ Assign cases**. Click it, then:
  1. Tick the cases, one by one, with **Select all on this page**, or with **☑ Select the N cases in the Queue**.
  2. Choose the **New case owner**.
  3. Click **Assign N case(s)**.

  The cases move at once (no approval needed, since the IM on duty is the approver), and any waiting request for them is closed. With no IM on duty set, managers use the usual ⇄ Transfer cases bar, which moves cases straight away.
- **One pop-up:** the new owner gets a single pop-up for all the cases assigned to them ("3 cases assigned to you"), listing every case number and who assigned them, not one pop-up per case.
- **Agents can still ask for a Queue case:** "⇄ Transfer cases", tick it, then choose themselves. That needs the IM on duty's approval, as any transfer.
- **Unchanged:** transfers by agents (with approval), new cases, Customer Hold, reminders, alerts, realtime saving and attendance.

The page was changed directly with `tools/dec19b_patch.py`.

Tests: `tests/dec19.js`.

## Dec 19: "On Hold - Handed over to India IM"; the Hand-over queue (no automatic hand-over at EOS)

**New case status: On Hold - Handed over to India IM.** It is in the case status list for IM and CSR cases, right after "On Hold - Severity Verification", and works the same way:
- Choosing it pauses the station clock (the SLA duration) at once. The case shows "⏸ … · station clock paused" with a "▶ Resume now" button.
- Changing the status to anything else starts the clock again from where it stopped. Time on hold is never counted against the SLA.
- Going straight from Severity Verification to India IM (or back) keeps a single pause; only the reason changes, and that is logged.
- A status that arrives from another screen, a bulk upload or the PET sync pauses and resumes the clock too. Closing the case ends the hold.

**No automatic hand-over at EOS: the Hand-over queue.**
- **At EOS:** when an agent reaches end of shift, or leaves the shift schedule, their open cases go to the Hand-over queue instead of being dealt out to the agents online. An agent can also move their cases there themselves before EOS ("Move my N open cases to the Hand-over queue now").
- **Sharing off:** hand-over cases are no longer shared out again when someone signs in or comes back from Unavailable.
- **The #hand-over-queue panel:** a Slack-style panel at the top of the page. Each message shows who handed the case over and when, the case (click to open it), and any pending request.
- **The IM on duty** (the Incident Manager POC) picks a person under "Assign to…" and clicks **Assign**. The person gets the usual assignment notice.
- **Anyone else** clicks **🙋 Request this case**. The request reaches the IM on duty as a "⇄ Transfer approval needed" card, the same Slack-style card as any other transfer, and also shows in the queue. **Approve** moves the case to the person who asked; **Reject** leaves it in the queue. The person who asked can withdraw the request.
- **No IM on duty:** a manager assigns and approves.
- **Unchanged:** new cases (owned by the person who enters them), transfers by hand from the case window, Customer Hold, reminders and alerts.
- **For testing only:** the old automatic hand-over is still in the code but switched off. Only the older automated tests (`feature_checks.js`, `sla_profiles_queue.js`) switch it on, to keep checking it. There is no setting for it in the app.

Tests: `tests/dec19.js`.

## Dec 16 (b): New Year voice in sync, clean sound, the year said in words

- **In sync:** each number is now spoken as it appears. The app measures how long this device's voice takes to start and starts each word that much earlier (0.1–0.9 s). It warms the voice up 30 seconds before the countdown, prefers the device's own offline voice (network voices are slow to start), and never lets words queue up behind, so the voice can't fall behind the screen. The tick now sounds exactly when the number changes.
- **Clean sound:** the fireworks, horns and crowd are softer and pass through a limiter, so nothing clips (measured peak 0.70, no clipped samples). They also step back while the voice speaks. The voice uses normal pitch and speed in one clear voice, plus a second voice if the device has one.
- **The year in words:** the voice says "Happy New Year! Welcome, twenty twenty-seven!". Other years follow the same rule: 2028 is "twenty twenty-eight", 2030 "twenty thirty", 2100 "twenty-one hundred". The screen still shows "Welcome 2027!".

Tests: `tests/dec16.js`, which also checks the timing of each number and the year words.

## Dec 16: New Year sounds, a parade for every season, Vendor Managers, project task reminders, PET Audit findings report

**New Year countdown, every year, with sound.**
- At 11:59:50 PM on Dec 31 (team time), the countdown runs every year for the coming year: Welcome 2027, then 2028, and so on. It no longer depends on which season is chosen.
- A voice counts "ten … one" with a tick each second. At midnight come fireworks (whistles, bangs, crackle), party horns (torotot), car horns and a cheering crowd, with voices shouting "Happy New Year!" and "Welcome 2027!".
- All of it is made in the browser with Web Audio and the device's own voice, so nothing is downloaded. It uses the app's alert volume and stops when "Cheers!" is clicked.
- Settings → Theme has two new switches, both on by default: "New Year countdown every Dec 31" and "With sound". "🎆 Preview the New Year countdown (with sound)" plays it.

**A parade for every season.** Like Santa's sleigh and his reindeer, each theme now crosses the cases table as a parade every 10 minutes: three marchers lead, and the mascot rides behind. All parades head left.

| Theme | Parade |
|---|---|
| New Year | Party-hat kids with torotot, and Baby New Year's rocket |
| Sinulog | Drummers and dancers in feather headdresses, and the Sinulog float |
| Valentine's | Little cupids on a heart ribbon, and Cupid's heart carriage |
| Women's Month | Women with sashes, flowers and a ♀ banner, and the Women's Month float |
| Summer | Beach kids with a beach ball, ice cream and a surfboard, and the banca |
| Flores de Mayo | Sagalas under flower arches, and Reyna Elena's Santacruzan arch |
| Pride Month (June) | Marchers waving rainbow flags, and the rainbow float |
| Tag-ulan | Kids with umbrellas and a paper boat, and the paper boat |
| Buwan ng Wika | Kids in barong and Filipiniana waving Philippine flags, and a jeepney |
| Ber months | Carolers with parols and a tambourine, and the parol float |
| Halloween | A ghost, a little witch and a bat with candy buckets, and the witch on her broom |

**Vendor Managers are not agents.** Whether by role or by the Vendor Manager team in Settings › Profiles, Vendor Managers:
- do not show in Agent Status (the list or its counts), the agent performance report, the bulk-assign list or the corner gifts;
- never need to log in and are never Absent.

**Project task reminder pop-up.** The pop-up now shows the task itself:
- its project and milestone, its status, dates, due time and reminder;
- what it depends on, the project owner and the owners (with each owner's part);
- its progress, description and subtasks.

"Open task details" opens the full task window. A project's own reminder lists the tasks due now, with their dates, owners and progress.

**Reports ▸ 🔍 PET Audit findings.**
- **Filters:** period (This month / Last month or any dates), owner, and open or completed audits.
- **The page:** KPI tiles (audited cases, with findings, clean, readiness, at risk, revisits, misses, late parts) and key findings written out in sentences. Charts show findings by type, misses by category, readiness checks (Yes / No / N/A) and audits per week. There are tables by owner and by PAT case owner, and every audited case with its findings (click one to open it).
- **What counts as a finding:**
  - a part delivered after the promised ETA, or an ETA passed with no delivery recorded;
  - an FE scheduled before the part arrives;
  - a scissor lift not confirmed, or one arriving after the FE;
  - no spotter;
  - a maintenance window not confirmed with T2 or with the store;
  - a case at risk, or at risk with no next action plan;
  - a revisit needed;
  - a miss.
- **Excel:** "⬇ Excel (formatted, with charts & summary)" builds the workbook in the browser, with no library to download. It has 4 sheets:
  1. **Summary:** banner, KPI tiles, key findings, tables, and 4 native Excel charts that stay editable.
  2. **By Owner:** with a chart, and a PAT case owner table.
  3. **Audited Cases:** every field, real dates, coloured Yes / No / At risk, filters and a frozen header.
  4. **Findings Detail:** one row per finding, ready for a pivot table.

Tests: `tests/dec16.js`. `tests/dec14s.js` now checks Cupid's parade.

## Dec 15: Each owner completes their own part; season garlands

**Tasks with more than one owner.** This covers project milestones, tasks and subtasks, and calendar tasks set for several people.
- Each owner marks only their own part: "✓ Complete My Part" in the project, or the checkbox or "Mark my part as completed" in the calendar.
- The task is complete only when every owner has marked theirs. Until then it shows the share done next to its name (for example "2/3 · 67%"), and the progress bars, project % and milestone % count it.
- The details list each owner with ✓ or ○ and the date they marked their part.
- An owner can reopen their own part. The others stay done.
- A manager or project owner who is not one of the owners still completes or reopens the whole task for everyone. So does the Status menu in Edit Project or in the task details.
- Repeating tasks keep each owner's part per day.
- Tasks with one owner work exactly as before. Tasks completed before this update count as done for every owner.

**Season garlands.** Christmas keeps its evergreen garland and bulbs. The other themes hang their own pieces on the header garland and on the panel, card, welcome and alert strings, swaying gently:

| Theme | Garland |
|---|---|
| Sinulog, Summer, Pride, Buwan ng Wika | Banderitas (rainbow for Pride, flag colours for Wika) |
| Valentine's | Hearts |
| Women's Month, Flores de Mayo | Flower garlands |
| New Year | Gold stars |
| Tag-ulan | Raindrops |
| Ber months | Mini parols |
| Halloween | Pumpkins and bats |

The settings switch is named after each theme's garland.

Tests: `tests/dec15.js`. `tests/dec3c.js` now expects "Mark my part as completed" for its two-owner task.

## Dec 14: A theme for every month, New Year countdown, Vendor Managers, date cascade, shift start/end tasks

**Seasonal themes.** Christmas (Nov 1 – Dec 30) is unchanged. Every other month now has its own theme. Each theme replaces every Christmas element: the mascot on the Due tile, the list, the traveller that crosses the screen, the helpers and sacks on cases, the login vines, the lights, the falling particles, the corner card and its countdown, the announcement pop and the colours.

| When | Theme | Mascot on the tile | List (instead of the naughty list) |
|---|---|---|---|
| Dec 31 – Jan 7 | New Year | Baby New Year (year sash, party hat, torotot) | New Year's Resolution List |
| Jan 8 – 31 | Sinulog | Sinulog dancer | Pit Señor list |
| February | Valentine's | Cupid (reminds about due reminders) | Sweethearts list |
| March | Women's Month | Maria | Women's Month list |
| April | Summer | Beach buddy | Summer list |
| May | Flores de Mayo / Santacruzan | Reyna Elena | Flores list |
| June | Pride Month | Pride pal | Pride list |
| July | Tag-ulan (rainy season) | Ulan | Rainy-day list |
| August | Buwan ng Wika | Juan | Wika list |
| September | Ber months | Parol kid | Ber list |
| October | Halloween / Undas | Friendly witch | Spooky list |

**The option.** In Settings → Theme → Season:
- "Every month" picks the month's theme by itself.
- Each pack can be chosen on its own, with its own on/off switches.
- "Then a theme for every month" is on by default: after a chosen season ends, the month's theme follows. Turn it off for the old behaviour, where nothing shows after the season.
- Each pack has a Preview button. "🎆 Preview the New Year countdown" plays the countdown.

**New Year countdown.** At Dec 31, 11:59:50 PM (team time), a 10 → 1 countdown fills the screen. Then fireworks start and a "Welcome 2027!" pop-up appears. It closes with "Cheers! 🥂" or by itself after a minute.

**Vendor Managers.** They do not have to log in. They never show as Absent in the Shift Schedule or Agent Status, and no auto-absent or end-of-shift record is written for them.

**Project dates keep their duration.**
- When a start date moves, the target date moves with it, and so do the item's tasks and subtasks.
- Items that depend on it move by the same number of days (Finish-to-Start / Finish-to-Finish follow the end, Start-to-Start / Start-to-Finish follow the start).
- A milestone or task is stretched if its children now end later. Done items never move.
- This works in the wizard, in Add Work Item and in Edit Project, where moving the project start moves its end and the whole plan.
- Adjust Target Date keeps its own history and dependent-move log as before.

**Tasks at everyone's shift start or end.**
- In the task form, under When, choose "At everyone's shift start" or "At everyone's shift end", plus a duration.
- Each person gets the item and the reminder at their own shift time. On a rest day the item shows as all-day.

Tests: `tests/dec14.js`, `tests/dec14s.js`.

## Dec 10 (c): Workload detail windows; the team table on laptop screens

- **Team Schedule & Workload (Weekly / Monthly) now shows on every screen.** On shorter screens (e.g. 1366×768) the page's
  column layout squeezed that card down to its header, so the table and its Weekly / Monthly switch looked missing.
  The page's sections no longer shrink (`.wk-page>*{flex:none}`); the page scrolls instead.
- **Detail windows, laid out like the reference pictures** (app font and text sizes, `#wk-dt`, `build/workload.js`):
  - **Total Scheduled Work – Details** (the Total Scheduled Work tile, Total Scheduled Hours / Average per Member in the
    summary): totals by status, members and hours; trend of tasks / activities per day (per week for long ranges);
    work by type; work by status; the details table with search, All Projects / All Owners / All Status, Export (CSV
    of the rows shown), pages and rows per page; hours by team member; key takeaways.
  - **Workload Insights – Details** (Heaviest Day, Lightest Day, Workload Balance, the Peak / Lowest tiles): the selected
    insight, members involved, activities, average per member, completion; workload by team member; activities
    breakdown; workload summary; top 5 activities; hourly workload distribution; key takeaways and recommendations.
  - **Workload Trend – Details** (a trend bar): daily (or weekly, in Monthly) team hours with heaviest / lightest marked
    (click another bar to switch); day insights; workload by team member; activities breakdown; top activities; trend line.
  - **Member Schedule Details** (a name, total, level, day cell, member bar, highest / lowest, any name in a list):
    photo, name, role, email; hours, activities, workload level, completion; Weekly Schedule / Daily View / Task List /
    Activity Summary; week arrows; Week / Day / Agenda; the week grid with hours per day, all-day row and the activities
    by type; workload summary, tasks & activities by type, workload trend. **Open in Calendar** (and clicking an activity)
    opens that person's calendar on that day (managers / Developer: anyone; others: themselves).
  - Total Team Members, Average Workload and the distribution segments keep their short lists; names there open
    Member Schedule Details. Esc or × closes a window.
- **Types:** Project Tasks (project work), Meetings, Process Activities (tasks, report reviews, follow-ups), Training /
  Enablement, Others (team activities, other). Training, report reviews, follow-ups and "other" items now count as
  workload too (personal items still do not).
- **Status:** Completed (ticked done; a meeting / team activity once it has ended), In Progress (started), Not Started.
- Tests: `tests/dec10c.js` (all four windows, filters, pages, export, tabs, fonts, phone, 1366×768 table); `dec10b.js`
  updated for the new click targets; page-size budget in `test_delta.py` +60 KB.

## Dec 10 (b): Workload dashboard (calendar side menu ▸ Workload)

The Team Schedule & Workload Dashboard, laid out like the reference picture, in the app's own font and text sizes
(`build/workload.js`, names `wld*` / `WLD*`, styles `.wk-*`). Managers and the Developer see the whole team (everyone on
the Shift Schedule, managers included); everyone else sees their own workload (the same rule as the calendar's name list).

- **Where the hours come from:** the calendar itself. Every task, meeting / activity and project task / subtask
  *assigned* to the person (not just made by them), day by day as the calendar shows it: a task over several days counts
  its piece inside that day's scheduled hours, All Day = the whole scheduled hours, an item with no end = 30 min.
  Reminders, OT filings, milestones, draft or hidden projects and items shared with everyone (other than meetings /
  activities) are not workload.
- **Level:** hours against the person's scheduled shift hours: Light up to 50 %, Medium over 50 – 80 %, High over 80 %.
  Day cells: green up to 50 %, yellow to 80 %, orange to 100 %, red over 100 % of that day's shift.
- **Top (date range, top right; default this month; quick This week / This month / Next month):** Total Team Members,
  Total Scheduled Work (distinct tasks / activities), Average Workload (hours / person / week), Peak and Lowest Workload
  (heaviest and lightest working day), plus Workload Distribution, Workload by Team Member and Workload Summary.
- **Middle (Weekly / Monthly with arrows, All Members or one member):** Workload Trend (total hours per day, or per week
  in Monthly; heaviest marked), Workload Insights (heaviest day, lightest day, balance: Good / Fair / Uneven by the
  busiest member against the average, variance = heaviest day − lightest day) and the team table (total, level, hours
  and tasks per day or week). Saturday / Sunday show only when someone works or has work then.
- **Everything is clickable:** a name, total, level, day cell or member bar opens that person's calendar (the day for
  a day cell, otherwise the week); a trend bar, KPI tile, insight, distribution segment or summary row opens the list
  behind it, and each name in the list opens that person's calendar.
- Tests: `tests/dec10b.js`. Updated: the calendar menu checks in `dec3c.js`, `dec7d.js`; the page-size budget in
  `test_delta.py` (+32 KB).

## Dec 10: case status "On Hold - Severity Verification"; the person who enters a case owns it

**On Hold - Severity Verification** (case status, next to Customer Hold; also for CSR cases)
- Choosing it stops the station SLA clock at once. It stays stopped until the case status is changed to anything else,
  then runs again from where it stopped. The time on hold is kept (`stP`) and never counted against the station SLA,
  so warnings, breaches, reports and exports all leave it out.
- No alarm or checklist item is needed (unlike Customer Hold, which is unchanged). The case window shows an orange
  "station clock paused" box with **Resume now (Ongoing)**; the status badge shows ⏸; the Station SLA Status reads
  "Paused (Severity Verification)". The history records when the hold started and ended and how long it lasted.
- The hold follows the saved status, so a status set on another screen or by bulk upload pauses from the time it was
  set. A PET sync does not change the status while the hold is on (same as Customer Hold). A station move keeps it
  paused in the next station; closing the case ends it. Stored on the case as `sv: {at, by}`.

**New cases are owned by the person who enters them**
- Add Case no longer auto-assigns: the person who enters the case is its owner (no round-robin turn, no "assigned"
  notice to themselves). The pop-up after adding says "Case owner · You entered this case".
- Only if the person entering it is not on the shift schedule does the case go to an on-shift agent as before, and
  the history says why.
- Hand-overs (EOS, transfer, unavailable) are unchanged. Bulk upload is unchanged (it shares old cases by the
  hand-over rule).
- Tests: `tests/dec10.js`.

## Dec 8: Store Hours format; PAT Case Owner; steadier server (no white screen / reload)

**PET Audit window**
- **Store Hours** is picked as a first day, a last day, an opening time and a closing time, and saved as text in the
  form `Mon-Sat: 6:00am - 10:00pm` (one day: `Sun: 8:00am - 8:00pm`). Nothing is saved until the days and both times are
  picked; the line under the field shows how it will read. An audit saved earlier with a date and time still opens and
  shows that earlier entry.
- **PAT Case Owner** (in the Case box, under Owner): a list of the names on the **PAT shift schedule**. The server reads
  them read-only from the PAT database (`config/staff`, only names and roles) through the new `pet_staff` operation and
  keeps them for a minute; the page keeps the last list too, so a short PAT outage still shows it (with a note). A change
  is written to the audit's history. Same PAT connection settings as the PET Station lookup (`PET_MONGODB_URI`,
  `PET_MONGODB_PASSWORD`, `PET_MONGODB_DB`).

**Server (no white screen, redraw or reload)**
- `.streamlit/config.toml`: `disconnectedSessionTTL = 7200`. A page whose connection dropped (laptop asleep, phone screen
  off, tab in the background, Wi-Fi change) finds its own session again when it comes back, instead of a new one that
  rebuilt the app's frame (white screen, then a full reload). Streamlit's default kept a dropped session for 2 minutes.
- The change log is now also kept in MongoDB next to each change counter (`_meta.<collection>.log`, the last 400
  changes). After a server restart, or for a change saved by another server process, open pages still receive only the
  changed documents instead of the whole collection again, which replaced the data under the screen and redrew it.
  The change counters are read without these logs; the save never waits for the log.
- The side panel (storage status) is drawn after the app's frame and can no longer end a run before the frame is drawn.
- Tests: `tests/dec8.js` (browser), `tests/test_dec8.py` (server).

## Dec 7 (d): the calendar on a phone; the header on a phone

**App header (screens up to 640 px wide)**
- The app name keeps its own room, so the calendar, settings, name and log-out buttons are no longer covered by it.
- The name button shortens with "…".
- The header's subtitle is hidden on a phone.

**Calendar (screens up to 760 px wide)**
- **Sections:** Calendar, Projects, Reports and Settings move to a bar at the bottom of the screen.
- **Header:** wraps onto two rows: the title, name and Home, then the search box across the full width.
- **Scrolling:** the page scrolls, and Focus for Today, Upcoming Activities and the legend come under the calendar.
- **Weekly and Monthly** scroll sideways inside their box, so days stay readable. **Daily** and **Agenda** fit the screen; Agenda rows are tighter.
- **Projects, Reports and Settings:** grids become one or two columns (KPI tiles two to a row), wide tables scroll sideways, and filters wrap.
- **Create Project:** the header, Import / Template buttons and footer buttons wrap to fit.
- The desktop layout is unchanged.

**Tests**
- New: `tests/dec7d.js`, checked at 390 px and 360 px wide, plus the desktop layout.

## Dec 7 (c): two text sizes across the app, more clickable charts, at-risk reminders

**Text sizes**
- The whole app now uses two text sizes, both smaller than before:
  - every header and sub-header: 15 px (`--fhd`);
  - all body text: 12 px (`--fs`).
- **How sizes are assigned:** each size in the page is sorted by what it was (under 16 px becomes body, 16 px and up becomes header), including sizes that grew with the window. Every heading tag uses the header size.
- **What keeps its own size:** logos, avatar initials, icons, the agenda date badges and the cursive lines.
- The theme's text-size slider still scales both sizes.

**Clickable charts** (in addition to Dec 7 b)
- The **KPI tiles** on every Reports tab open the list of what they count, for example Overdue Tasks lists the overdue tasks.
- A project's **WBS Progress** donut and its legend open the work items behind each part: Completed, In Progress or Not Started. Click one to open it.

**At risk of delay: a reminder**
- **Tasks and subtasks** are at risk when they are overdue, or due within 2 days and behind (not started, or progress well under the time used).
- **Milestones** are at risk when they are past their target date, their target moved later, or a task under them is overdue.
- **Who is reminded:**
  - each owner, about their own items;
  - the project owner, about items without an owner and every milestone.
- **The reminder:** it pops up (like the calendar reminders) listing the items and why each one is at risk.
  - Click an item to open its project and the item.
  - **Open project** opens the first one.
  - **Got it** stops it for the day. It comes back the next day if the item is still at risk.
- It follows the in-app reminders setting.

**Tests**
- New: `tests/dec7c.js`.
- Updated for the new sizes: `dec6d.js` and `dec7b.js`.

## Dec 7 (b): smaller project title, readable header, clickable report charts

- **Project title:** 26 px instead of 38 px, at most two lines. The full name shows on hover. The folder icon is smaller to match.
- **Calendar header:** the page title and the breadcrumb (Projects › project name) now sit on a frosted white panel, so they stay readable on any wallpaper or skin. A long project name in the breadcrumb is shortened with "…", with the full name on hover.
- **Clickable report charts:** on every Reports tab (Overview, Project, Task, Activity, Timeline & Milestone), these now open a details list:
  - donut slices and their legend rows;
  - the bars of the completion trends;
  - the completion-rate points.
- **The details list:**
  - It shows what the chart part counts: projects, tasks, activities or milestones, each with dates, owner or project, and status.
  - Clicking a line opens that item.
  - Close it with × or by clicking outside.
- **Tests:** new `tests/dec7b.js`.

## Dec 7 (a): tidier calendar views, assigned-only Focus, manager schedule, Excel import, stability

**Calendar**
- **Weekly:** activities that fill the whole scheduled shift (All Day items, and the middle days of a task over several days) now sit in the **All day** row instead of covering the hour grid.
  - The All day row shows 2 per day, then **+N more**.
  - In the grid, at most 2 activities sit side by side; the rest go into a **+N more** box.
  - Each "+N more" opens a short list; click an item there to open it.
- **Daily:** whole-shift activities are all listed in the All day row, three to a line. The grid shows up to 4 side by side, then **+N more**, so nothing is hidden under a full-block bar.
- **Agenda:** an open day now grows to show all of its activities. Before, the day boxes were squeezed and cut off.
- **Focus for Today and Upcoming Activities** list only what is assigned to you. A project's milestones, tasks and subtasks owned by someone else stay off these lists, even for the project owner or whoever created the project. They still see the whole project on the calendar itself. The welcome page uses the same Focus card.
- **Manager schedule:**
  - A manager's schedule comes from **Calendar Settings › My weekly schedule**. Uploading a monthly shift schedule no longer overwrites a manager, and day values left by an earlier upload are not used for managers.
  - A day a manager changes in the app (the calendar's day pop-up) still counts.
  - Staff rows update from the upload as before.

**Projects**
- **Published plan:** shows every row at full height, so the page scrolls rather than a short box with empty space under it.
- **Speed:** while Create Project (or a work item window) is open, the calendar behind it is no longer rebuilt for every change that arrives. It catches up once the window closes, so adding many milestones and tasks stays quick.
- **Import from Excel**, on the Projects list and in Create Project step 1, with a **Template** download:
  - **The template:** `templates/IVM-LOGIC Project Template.xlsx`, also inside the app. It is a formatted workbook with an Instructions sheet, a **Project** sheet (required cells in yellow; drop-downs for Type, Priority and Status) and a **Work Items** sheet (ID, Type, Parent ID, Title, Work Stream, Owner(s), Start / End Date, Depends On, Dependency Type, Description; drop-downs; an example plan).
  - **Importing:** fills in Create Project with the details, milestones, tasks, subtasks, workstreams, owners, dates and dependencies, then opens Plan & Schedule so it can be checked before Save as Draft or Create Project.
  - **What gets fixed up:** a blank Type or Parent is worked out from the ID (1 / 1.1 / 1.1.1). Names the app does not know, unknown values and broken references are listed in a "please check" note.
  - **Wrong file:** a file that is not the template is refused with a clear message.

**Stability (the app crashing)**
- The server keeps only a small summary of each browser message instead of the whole message, which can carry pictures and whole documents.
- Answers waiting for a browser that stops acknowledging are capped.
- A message with requests is answered with one quick extra run instead of building the reply twice. This means less memory and less work on every one-second exchange.

**Tests**
- New: `tests/dec7a.js`, plus `tests/fixtures/pj_template_aoa.json` (the template's content).
- Updated: `dec6.js` (the Import button; Upcoming shows only assigned items) and `dec6i.js` (the plan no longer scrolls inside its box).

## Dec 6 (j): workstream per milestone, task and subtask

- **Per work item:** the workstream (**People**, **Process** or **Technology**) belongs to each milestone, task and subtask, not to the project.
  - You pick it in Add Work Item (Create Project, step 2), in Add Milestone / Task / Subtask, and in Edit Project.
  - A subtask with no workstream of its own follows its task ("Same as the task").
- **In the Gantt chart:** a **Work Stream** column, after Task / Milestone, shows each row's workstream as a colour-coded label with an icon, as in the reference picture:
  - People: purple, with a people icon.
  - Process: blue, with a gear icon.
  - Technology: orange, with a screen icon.
  - Rows without a workstream show "—".
- **Legend:** a "Work Stream: People · Process · Technology" legend sits above the chart, on the published page and in Edit Project.
- **Shown in all three plan tables:** the published page, Edit Project, and the Create Project plan. The bars keep their usual colours.
- **Elsewhere:** the workstream also shows on the work item's details window and in the calendar's hover details.
- **Removed:** the project-level Workstream added in Dec 6 (i). That means its field in Create / Edit Project, the list filter and column, and its Project Details row.
- **Tests:** `tests/dec6i.js` was updated. `dec6.js` and `dec6b.js` now expect the new column.

## Dec 6 (i): workstreams, a published project page, drafts that can be published, hover details, no redraw

**Workstream**
- Replaced in Dec 6 (j): the workstream is now set per milestone, task and subtask, not per project.

**No visible redraw; the page keeps its place**
- The calendar, the project pages, Create Project, the task form and the welcome page are now updated in place (`domMorph`): only what changed is touched.
- Before, every change (yours or one arriving live) rebuilt the whole screen. The page flashed, cards faded in again, and anything scrolled jumped back to the top.
- Now the scroll position, focus, typed text and pictures stay as they are.
- In **Create Project**, adding or changing a task no longer jumps back to the top of the window.

**Published project page** (laid out like the reference picture)
- **Header:** the title with **Edit**, **Export** and ⋯.
- **Info strip:** dates, members, owner and overall progress.
- **Milestone stepper**, with "Current: …".
- **Two columns:**
  - Left: **Plan & Schedule** and **Work Breakdown**, with Overview, Team, Attachments, Notes and History still available as smaller tabs.
  - Right: Project Details, Team, Milestones and Recent Activity.
- **Plan:** columns are # / Task / Milestone / Status / Duration / Start / Finish.
  - A revised target keeps its ↻ history, with the original target inside.
  - ⋯ on a row still completes the item or adjusts its target date.
- **Add Task / Add Subtask / Auto Schedule / Set Dependency** now appear only in **Edit Project**. A published project is view-only until Edit is clicked.

**Gantt chart**
- The month labels are side by side. A header style meant for the weekly scale had stacked them one per line.
- Every month (or week) gets enough width to read. The chart scrolls sideways with the task columns fixed, and the header row stays on top while scrolling down.
- The chart now uses most of the window height.
- The two large legend cards are replaced by one slim legend line under the chart.
- The "Today" label no longer goes off the edge.

**Drafts**
- **Edit** (or **Continue Draft**) on a draft opens the same Create Project steps with everything saved. **Publish Project** makes it a live project, logged as "Project created from draft".

**Calendar**
- **Hover details:** hovering an activity shows its details in Month, Week, Day, Agenda and Upcoming. You see the title, type, status, day, time, owners, project, place and notes.
- **Owners' calendars:** project milestones, tasks and subtasks appear on their owners' calendars, even when the owner is not on the project team.
  - Each person sees the project work assigned to them.
  - The project owner and whoever created the project see all of it.
  - Items without an owner show for everyone on the project.
  - Before, everyone on a project saw every task, which crowded the calendar.
- A draft stays off the calendar until it is published.

**Tests**
- New: `tests/dec6i.js`.
- Updated for the intended changes: `dec4.js` and `live_dec3b.js` (pick a workstream), `dec6.js` and `dec6b.js` (new page and columns; buttons only in Edit), and the Daily check (a piece of a task over several days on a working day).
- `feature_checks.js` and `sla_report.js` have checks that fail just after midnight. The previous build fails them in exactly the same way at that hour.

## Dec 6 (h): tasks over several days, green scheduled hours, one tick box in Focus for Today

**Tasks over several days**
- The task form has a **Start Date** and an **End Date**. For a task over several days, the Start Time belongs to the start date and the End Time to the end date. Duration shows the number of working days.
- On the calendar the task shows once a day, inside the person's scheduled hours:
  - the first day runs from the start time to the end of the shift;
  - the days in between cover the whole shift;
  - the last day runs from the start of the shift to the end time.
- The person's **OFF** and **PTO** days are skipped. They are not shown and are not counted in Duration. A day with no shift falls back to the whole day.
- **All Day** now means the whole scheduled hours (for example 08:00–17:00). It shows as a block across the shift in Week and Day views, labelled "All day". With no shift that day it stays a whole-day item.
- **Projects:** project tasks and subtasks over several days follow the same rules. They are not shown on the person's OFF and PTO days.
- A repeating task keeps working, and the label of each day's piece shows the whole span (for example "Dec 7, 1 PM – Dec 10, 11 AM").

**Calendar look**
- The scheduled-hours band in Week and Day views is now a clear green, with a green edge.
- **Break** is removed from the task types, the activity types, the legend and Reports. Existing Break items show as Non-Project, and are saved as Other when edited.

**Focus for Today and Upcoming Activities**
- **Focus for Today:** each row has one tick box, the working one, which counts toward Today's Progress. The ticked-box Task icon looked like a second box, so it is removed; meetings and other types keep their icon.
- **Upcoming Activities:** the non-working Task icon is replaced with a working tick box. Ticking it completes the item without opening it.
- The Focus card now has its own highlight: a warm gold background and border. The other cards stay white.
- **Welcome page:** shows the calendar's own Focus for Today card, built by the same code (`cvFocusHtml`) with the same styles and the Inter font. Ticking there completes the task, and the progress updates at once. Clicking a title opens the calendar on that day with the item.

**Tests**
- New: `tests/dec6h.js`.
- Updated for the intended changes: `dec3c.js` (the Focus title and the End Date), `dec4.js` (OFF/PTO skipping is covered by dec6h) and `dec6.js` (no Break type).

## Dec 6 (g): white screen, lost saves, slow start-up, clean-up

**White screen (the app frame being rebuilt)**
- Every reply to the browser is checked before it is drawn (`json_safe` in `streamlit_app.py`). A value Streamlit could not turn into JSON (a database date or id, a NaN) made the run fail. Streamlit then put an error box where the app was and rebuilt the frame on the next run: a white screen, a reload, and the answers in that reply never arrived. Normal replies pass through unchanged.
- The theme style sheet is rewritten only when the theme really changed. Re-applying the same theme (every time the shared theme arrived) restyled the whole page and made an image skin decode again (a flash).

**Data not saved / not live (reminders, history, attendance log-ins)**
- Reproduced with `tests/live_stress.js`: an agent sets 10 reminders, then the frame reloads 150 ms later (as in a white screen). Before this fix all 10 reminders were lost: a case change waits 0.25 s, and behind an earlier save of the same case, before it is sent. Now, when the page is closed or reloaded (also when Streamlit rebuilds the frame), every case with unsent changes is sent at once: what differs from the database copy, with list fields carrying their base so the server merges them. The request goes into the outbox, which the next page sends again.
- The outbox now also keeps and re-sends sign-ins (`avail`, which carries the shift's log-in) for 12 hours. A case change made only of merged list fields (checklist items with their reminders, orders, ...) is kept for 7 days through an outage. Before, sign-ins were never re-sent, and reminder changes were dropped after 2 minutes (after a reload) or 15 minutes (offline). A late copy cannot overwrite anything newer: the server keeps every sign-in time and the first log-in, and merges list fields. Settings (shift schedule) are still never replayed, and other case fields still only for 2 minutes. Test: `tests/shim_outbox_keep.js`.
- Measured on the test host with a 250 ms connection: 10 reminders and 20 history lines from one agent reach the manager's screen in about 1 s; a status change in about 1 s.

**Slow start-up**
- The login page no longer waits up to 8 s for the server's first answer (Dec 6 e); at most 1.2 s. The built-in picture is the team picture and old placeholder layouts are never used, so nothing old can show. Test: `tests/live_slow_start.js` (login page in about 1.3 s with a server that answers after 2.5 s).
- The copy of the data kept by the browser for an instant start is saved 2 s after the server's data arrives. Before, it was saved 20 s after a change or when the page closed, which often did not finish, so a quick refresh had no copy. It is now used up to 3 days old (was 12 hours, so every first opening of the day waited). It is replaced as soon as the server answers, and nothing moves on its own until then. Where IndexedDB is blocked inside the frame, the copy is kept as text when it fits. A second visit with a slow server now starts in about 0.3 s instead of 2.6 s.
- Server: the first answer of a new session reads the collections that changed at the same time (a few threads) instead of one after another, and the list of collections is kept for a minute. Test: `tests/test_dec6g.py`.
- The in-memory store (local runs and tests) now leaves attendance out of the first answer and limits big collections, exactly like the MongoDB store, so tests check what production does.

**Clean-up**
- Removed functions nothing calls (`sSet`, `setUser`, `prodCredsOf`), the unused `in_fragment` parameter, a stale comment in `shim.js`, the unused `assets/` folder, and the old view-switch styles.
- The feature checks now use their own small helpers instead of those functions.
- Tests that only failed late in the day now account for the time: a shift running past midnight (`dec3c.js`), and activities of today already over (`dec3c.js`, `dec6.js`).

## Dec 6 (f): IVM•LOGIC, with the team picture as the login page

- **Name:** the app is now **IVM•LOGIC**, Incident & Vendor Management • Live Operations, Governance, Incidents & Calendar. That covers the header, the browser tab, the welcome page and every message, the Streamlit page title, and the IVM•LOGIC ⇄ PET messages. File names (`web/im_logic.html`, `streamlit_app.py`) and the PET bridge's install marker are unchanged, so deployments and an already-patched PET Station keep working.
- **Login page picture:** the uploaded IVM•LOGIC team pictures replace the placeholder seat picture: web (1670×941) and phone (941×1672), built into the page as WebP. Each of the 15 people has a clickable face (`f1`–`f15`) on both pictures. Like the old pictures, the server serves them as separate cached image files.
- **Profiles kept:** names, passwords, accounts, roles and access are unchanged. The old placeholder faces matched no one, so each person clicks their own face once ("Whose face is this?", pick your name) to link it. That face becomes their profile picture. No face is fixed to a manager any more; managers claim their own face too and keep their manager access.
- **Old face placeholders:** a login layout saved on the earlier built-in placeholder picture (in the database or in a browser's copy) is no longer used, so its old face areas never come back. Layouts made on the new built-in picture are marked as such, and uploaded DIY pictures are not affected. Together with Dec 6 (e), nothing old shows before the current picture. Test: `tests/live_login_fresh.js`.
- Tests updated: `feature_checks.js` (login faces, built-in picture, DIY editor, seasonal picture), `dec6d.js`, `live_login_fresh.js`.

## Dec 6 (e): login picture shows at once, font picker back, welcome wallpaper, calendar cursive lines, Calendar Settings header

- **Login page:** the face picture and its faces are back (the *Select your profile* button from Dec 6 (d) is removed). The picture now stays hidden, with a small spinner, until the current login setting is known from the server and its picture has loaded. So neither the built-in face placeholders nor the copy kept from an earlier visit flash first; the current picture appears straight away. Local mode shows it at once; if the server is slow, whatever is there shows after 8 s. Test: `tests/live_login_fresh.js`, which fails on the Dec 6 (d) build.
- **Theme › Font:** the font picker is back, with 26 fonts in four groups:
  - **Clean:** Inter (default), System, Poppins, Nunito, Montserrat, Quicksand.
  - **Classic:** Arial, Verdana, Trebuchet, Georgia, Monospace.
  - **Fun:** Fredoka, Baloo 2, Comic Neue, Gloria Hallelujah, Permanent Marker, Lobster, Bubblegum Sans.
  - **Cursive & handwritten:** Patrick Hand, Indie Flower, Caveat, Kalam, Dancing Script, Pacifico, Satisfy, Great Vibes.
  - A Google font is loaded only when it is picked. The single text size and the Size slider stay. The calendar keeps Inter, as before.
- **Theme › Welcome page wallpaper:** upload a picture for the welcome page shown after signing in. You can preview it, remove it, and share it with *Apply to everyone*. Without one, the welcome page uses the theme colours or image skin.
- **Calendar cursive lines:** the bottom-left line ("Small steps make big progress." / "Stay Organized!") and the footer ("You've Got This!", the Focus signature and similar) use their original cursive font and size again.
- **Calendar › Settings:** same header as the other pages (title, search, the glass name drop-down for managers and the Developer, Home). The Month / Week / Day / Agenda switch and the date arrows above it are removed, along with their unused styles.

## Dec 6 (d): sign-in by name, calendar shows the Shift Schedule, Vendor Manager role, Add Case for everyone, Inter

- **Login page:** the face placeholders (copied from PET) are gone from the built-in picture. A glass **👤 Select your profile** button lists the names on the shift schedule (with a search). Picking a name works like clicking a face did: password if one is set, otherwise the offer to set one. *Sign in with HPE email* and *Sign up* are unchanged. A picture made in *Login page (DIY)* keeps its own face boxes.
- **Calendar header:** the profile picture beside Home is removed. The name drop-down (managers, the Developer) is now a frosted-glass button that opens a glass list of names (with a search when the list is long).
- **Calendar = Shift Schedule:** every view shows each day's entry from the Shift Schedule, coloured like the schedule (morning / afternoon / night shift, **OFF**, **PTO**, **Absent**):
  - **Monthly:** next to the date.
  - **Weekly:** under each day.
  - **Daily:** in the header.
  - **Agenda:** in each day's row.
  - Days off are shaded. This works on everyone's calendar (a manager looking at someone else's sees that person's schedule).
  - Managers not on the Shift Schedule set their own in **Calendar › Settings › My weekly schedule**.
- **Vendor Manager role** on the Shift Schedule (Role column; also read from an uploaded file):
  - On the schedule like everyone else.
  - Never dealt cases (not in the round robin, cover or hand-overs); the Cases column shows —.
  - Same access as an Incident Manager.
- **Shift Schedule:**
  - Clicking a day no longer opens the day pop-up. Managers type the shift straight into the day; others see it read-only.
  - The OT marker and the OT details on hover are removed. The day schedule (30-minute tiles), OT and log-ins are in the Calendar (✎ Edit shift, Plot OT).
- **Add New Case:** everyone can add a case (+ Add Task › IM Task), not only a manager or the IM POC.
- **Font:** Inter everywhere. All text is one size (13 px at 100 %); headers and sub-headers keep their sizes. *Settings › Theme* keeps the **Text size** slider (it scales everything); the font picker is removed.
- Tests: `tests/dec6d.js` (new). Updated for the changes: `dec3b.js`, `dec3c.js`, `tasks_ot.js`, `feature_checks.js`, `shim_integration.js`, `live_dec3b.js` (with an agent adding a case live), `live_tasks_ot.js`.

## Dec 6 (c): add a non-project task by clicking the calendar

- Click any time tile (Weekly / Daily) or day (Monthly / Agenda) to open **Add Non-Project Task** for that date and time, with the name box ready. Type a name and press **Save Task** — the task appears in that tile.
- Hovering a tile shows "+ Add task · <time>".
- Outside the shift (agents and the Developer), the same pop-up as OT filing offers **Plot OT**, **Add Non-Project Task** or **Task with OT**. The OT form's back button now says "Back to the task form".

## Dec 6 (b): tasks instead of events; project page actions; Edit Project; Timeline report; Excel / PDF / PowerPoint export

- **No more events — only tasks.** "+ Add" opens **Add Non-Project Task**:
  - **Task Details:** name, Category (Non-Project / Project + project), Task Type, description (500 characters).
  - **Schedule:** date, start / end time, duration, All Day, Outside-your-shift note, Urgent.
  - **Repeat:** every N days / weeks / months / years, weekdays, ends Never / On / After N, with a summary.
  - **Assignment** (owners, or Everyone) and **Priority**.
  - **Additional Options:**
    - **Reminder** per task (desktop and in-app pop-up).
    - **Tags.**
    - **Meeting link** (URL), which shows as a Join button.
  - Older events still open and save as tasks.
- **Tasks and Reminders tabs removed.** The menu is Calendar, Projects, Reports and Settings.
- **Project page tabs:** Overview, Plan & Schedule, Work Breakdown, Team, Attachments, Notes and History, plus an **Active Project** switch (off = Inactive and hidden from the calendar).
- **Plan & Schedule:**
  - Original vs Current Target with ↻ (click for the **Target Date History**); delayed bars are hatched to the new target with ⚠.
  - **Revised Dates** tile and filter.
  - Add Task / Add Subtask, **Auto Schedule**, **Set Dependency** (FS / SS / FF / SF; loops refused).
  - Row ⋯ menu offers **Complete Task** (completion date and notes) and **Adjust Target Date – Delay** (reason and remarks). An adjustment moves dependent items too.
- **Team** (add / remove members), **Attachments** (links, files up to 400 KB), **Notes**, and a **History** of every change.
- **Edit Project** is a page: details, team and the whole plan (status, dates, owners, delete). Nothing is saved until **Save Changes**; **Cancel** discards everything.
- **Reports ▸ Timeline & Milestone:**
  - KPIs.
  - Gantt in Week / Month / Quarter view.
  - Milestone status donut.
  - Milestone Details.
  - Schedule Performance.
  - Milestone filter.
- **Export menu:**
  - **Excel** workbook with Project & Milestone Report, Project Summary, Task Report, Activity Report, Timeline (Gantt) and Raw Data, including charts, progress bars and filters.
  - **PDF** (one landscape page per part).
  - **PowerPoint** (one slide per part).
  - **CSV**.
  - **Print Report**.
  - Excel and PowerPoint load their library from cdnjs the first time.
- Tests: `tests/dec6b.js` (local); `tests/live_dec3b.js` updated for the task form and Edit Project page.

## Dec 6: Calendar, Projects and Reports redone from the mock-ups; PET Audit "At Risk" filter

- **Calendar** (All Activities, Project & Non-Project):
  - **Monthly / Weekly / Daily / Agenda**, ‹ date ›, Today and **Filters** (categories, show completed, show shift hours, Reset).
  - Every activity has a type and icon:
    - **Project** (green flag): linked to a project, or a project's task, subtask or milestone.
    - **Meeting** (purple people), **Break** (pink fork and knife), **Overtime** (clock) and other **Non-Project** work (blue calendar).
  - **Weekly** shows the week number and Total / Project / Non-Project counts, with today's column outlined in green. **Daily** has Time / Scheduled Activities with a bar and badge per activity.
  - **Agenda** covers 7 days. Each day opens and closes and shows its date badge and "N Activities".
  - **Show in Calendar:** Project Activities, Non-Project Activities, Meetings, Milestones and Tasks (kept in this browser).
  - **Right side:**
    - **Focus for Today:** tick items off; **Today's Progress** updates as you go.
    - **Upcoming Activities:** Today / Tomorrow / This Week, with View All opening the Agenda.
    - **Activity Legend.**
  - Clicking a time or a day still adds (with the same OT / event chooser), and items outside the shift are still marked. Project tasks run from their start to their target date (a span). The project itself is no longer an item on the calendar.
  - The round home button closes the calendar.
- **Projects:**
  - KPI tiles: Total, In Progress, Completed, At Risk and On Hold (click to filter).
  - Tabs: **Project List**, **Timeline (Gantt)** (quarters and months, completed and remaining, milestones, Today line, legend) and **Milestones** (with its own KPIs).
  - Status / Project Type / Owner / Date Range filters, Reset, search, and 10 per page.
  - A **project page** has:
    - A breadcrumb, code and type, Edit / Export / ⋯, dates, members, owner and Overall Progress.
    - A milestone stepper marked "Current".
    - **Plan & Schedule:** the table plus a Gantt with dependency arrows and a Today line.
    - **Work Breakdown:** the WBS with Expand / Collapse All and Export WBS (CSV).
    - **Project Details**, Team, Milestones, Recent Activity, WBS Summary and Progress.
  - ⋯ offers Set status, Duplicate, Save as template, Delete and Export.
- **Create Project** is a 3-step wizard:
  1. **Project Details:** name, type, description, dates, priority, status, scope, deliverables, owner and team. A template can be the starting point.
  2. **Plan & Schedule:** **Add Work Item** adds milestones › tasks › subtasks, each with owners, start and target dates, a description, a milestone type and a dependency (FS / SS / FF / SF). The plan shows as a Gantt or a List.
  3. **Team & Review:** owner, team, roles, reviewers, approver, notes and settings (Include in Calendar, Enable Notifications, Set as Template), next to a live Project Summary.
  - **Save as Draft** keeps the project in your list only (not on the calendar).
  - **Create Project** shows a success card with View Project / Go to Projects.
  - **Edit** reopens the wizard. Only the items that changed get a new time stamp, so everyone else's ticks are kept when the server merges.
- **Reports** (new side-menu item) offers:
  - **Overview**, **Project Reports**, **Task Reports**, **Activity Reports** and **Timeline & Milestone**: KPI tiles, donuts, weekly completion trends, details tables and summaries.
  - Filters (Date Range, Project, Activity / Task Type, Owner, Status) that apply with **Apply**.
  - **Export**, which downloads the current tab's details as CSV.
- **PET Audits:** a new **⚠ At Risk** filter next to Open / Completed / All lists the open audits marked At risk (the red ones).
- Ticking a task, subtask or milestone records the time and adds a line to the project's Recent Activity.
- Removed:
  - The old "Track as a project" box in the event form.
  - The old project tracker page and its calendar.
  - The old calendar time grid and right-hand panels.

## Dec 4 (d): no Gantt in the Calendar tab, simpler repeat, smaller pop-ups, PET Audit keeps its place

- **Calendar tab:** the Gantt chart above the month grid is removed. The Gantt chart lives on the Projects page.
- **Repeat:** choose **Does not repeat** or **🔁 Recurring**.
  - Recurring shows **Every [number]** with **Days / Weeks / Months / Years** tiles (e.g. every 2 days, every 2 weeks, every 3 months, every year), plus the optional "Ends on".
  - A blank number means 1.
  - Items saved before keep working: "bi-weekly" opens as every 2 weeks, and "every weekday" still repeats on weekdays until changed.
- **Pop-up windows** (case, add, settings, announcements, calendar add / edit / details, PET Audit / Admin Task, OT, log-in fix and the others) are drawn a size smaller (86%), so the text is no longer too big.
- **PET Audit:** clicking a switch no longer jumps the window to the top. The window is only rewritten where it changed and keeps its scroll position.

## Dec 4 (c): Projects page (Project Tracker), everything clickable, multi-day spans, tasks no longer reset

- **Calendar side menu ▸ Projects** (the only new menu item) opens the **Project Tracker**, laid out like the mock-up:
  - **Header:** project picker, filter (only my projects) and ＋ New project.
  - **Summary:** status (On Track / At Risk / Behind / Overdue / Completed), dates, PM, the Overall Progress ring, and Total / Completed / In Progress / Not Started counts. The counts filter the Gantt chart.
  - **Project Timeline & Milestones:** a stepper with done ✓, current 📍 and upcoming ○.
  - **Gantt Chart:** Task / Phase, Start, End and Progress bars, on a month (or week / day) scale with a dashed Today line. › expands the subtasks.
  - **Calendar – Project View:** Month / Week / Day / Agenda, ‹ › and a month picker. Click a day to add an activity to the project.
  - **Upcoming Activities** with Meeting / Task / Milestone / Event / Reminder badges; View All opens the agenda.
  - **Project Key Dates.**
- **Everything opens.**
  - Tasks, subtasks and milestones open their own details (dates, due, reminder, PM, assignees, subtasks, Mark as done, Open project, Edit).
  - Events and reminders open their details. The project name opens the project.
- **Part of project:** any event, task or reminder can be linked to a project. It then shows in the project's calendar and upcoming activities.
- **Project activities in the calendar:** a project's tasks show on their due day and its milestones on their date, next to the other events and tasks. Clicking one opens it.
- **Several-day events are a span.** The event shows once (and its name at the start of each week). The other days show a thin band, not an item to do, and it is not in Today's Focus, Upcoming or the counts on those days. Its activities can be spread over the days.
- **Fix: adding tasks no longer resets the ones added before.** An older save echoing back from the server used to replace what was just added (calendar tasks, admin subtasks). Unechoed saves are now kept and joined with the echo.

## Dec 4 (b): Gantt chart on the month view; light switches in the PET Audit

- **Gantt chart** in place of the line timeline, on top of the month grid.
  - Pick a project. Each row is the event, a milestone (◆ on its day), a task (bar over its dates, filled by its progress) or a subtask (dashed bar under its task).
  - Rows show the assignees' initials, with weekend shading and today's column.
  - The PM and project progress are in the header. The chart scrolls when there are many rows; click a row to open the project.
- **PET Audit switches.**
  - Every Yes / No / N/A is now a three-position light switch (✗ No · N/A · ✓ Yes). The knob slides to the choice: red for No, grey for N/A, green for Yes.
  - At Risk and Revisit are two-position switches; At Risk Yes is red.
  - Clicking the chosen position again clears it.
  - Values save as before.

## Dec 4: new PET Audit fields, tabs fixed, Developer log-in tool, planner + project tracker with a timeline

- **PET Audit window ("What to look for").**
  - The reference / PET case # is kept, and so is the Owner, who gets the productivity point.
  - **Date and time fields** (enter in the store's local time; the window says so): Store Hours, Part ETA (Promised Time), Actual Delivery Date, Field Engineer ETA, Scissor Lift.
  - **Yes / No / N/A toggles:** Scissor Lift (Confirmed), Spotter, Maintenance Window from T2 (Confirmed), Maintenance Window from Store (Confirmed).
  - **At Risk (Yes / No):** Yes turns the window header red and flags the row red in the PET Audits list.
  - **Next Action Plan** and **Observation** text boxes.
  - **Revisit (Yes / No):** Yes asks for a reason (required).
  - **Miss:** FE / Vendor / PET / T2 / OM / SC / Other, with a "Specify" field (required for Other).
  - The list shows Part ETA, FE ETA, Scissor lift, Spotter, MW T2 / Store, At risk, Revisit and Miss.
  - The old Dispatch template / MW / Work-order-hold fields are gone from the window. The vendor list upload in Settings is still there; it no longer feeds the audit.
- **Case / task tabs.**
  - The Incident Cases / PET Audits / Admin Tasks tabs no longer squash to nothing when a filter inside (Open / Completed / All, Show all) makes the list long.
  - The open tab's table now scrolls inside the panel, with a sticky header, down to its last row.
- **Developer only: add a missing log-in record.** Reports › Agent productivity › Attendance › **🛠️ Add a missing log-in record (Developer)**. Pick the name, date and time, plus a reason ("System glitch…" by default). It is saved to the database at once (the same record a sign-in writes) and logged. Managers and June can still use the per-row ✎ / ＋ Add log-in fix.
- **Calendar: planner + project tracker.**
  - In the add / edit form, **📊 Track as a project** adds a **Project manager**, **◆ Milestones** (date, assignees) and a timeline.
  - Every task can be **assigned** to people and gets **subtasks**, each with its own assignee.
  - **👥 Add everyone** invites the whole team as attendees. Anyone can assign anyone.
  - The project manager and everyone assigned see the project on their calendar. Assignees tick their own milestones, tasks and subtasks; the project manager can edit the project.
  - Milestones show on their calendar day.
  - The details view shows the project manager, milestones, tasks with subtasks and assignees, and the project progress (milestones + tasks + subtasks).
  - **Month view timeline:** replaced by a Gantt chart in Dec 4 (b).
  - Milestones from two screens merge like tasks (server `task_merge` now also merges `ms`).
- **Typing kept.** Text typed in the add / edit window but not saved yet is no longer lost when a live update redraws the window.

## Dec 3 (k): Jeff's schedule is set once (weekly), not week by week

- **Calendar › Settings › Account information › 🗓️ My weekly schedule** has one field per weekday (Mon–Sun). Each takes HH:MM-HH:MM, OFF or PTO.
- **💾 Save my schedule** saves it as his weekly schedule. It repeats every week until he changes it again.
- Saving replaces any one-day changes already saved for those weekdays from today on.
- One-day changes are still possible: click the shift on the calendar.
- The old week-by-week editor (‹ › weeks) is removed.

## Dec 3 (j): add a missing log-in, OT pre / post only, Jeff's schedule in the calendar, OT or event by shift, Today's Focus

- **Add (or correct) a log-in.** For a day wrongly tagged Absent, or a log-in the system failed to save.
  - Who: managers, the Developer and June John Cruz.
  - Where: **＋ Add log-in / ✎ Change log-in** in Reports › Performance › Attendance (new **Fix** column), and in the Shift Schedule day pop-up ("🕘 Log-in this day").
  - Pick the time and a reason (required). It is saved at once to the same attendance record the sign-in writes, so the report, the Absent tag and the round robin use it straight away on every screen.
  - It keeps who added it, why, and what was there before. The report marks it ✎.
- **OT is pre-shift or post-shift only** (no "far from shift"), by the nearest shift. OT with gaps stays as separate blocks, so two pre-shift blocks with a gap show as two pre-shift OTs. Old "far" records are re-typed the same way. The OT report and Excel have Pre-shift / Post-shift columns only.
- **Shift Schedule:** Jeff Bote and Maricar Dela Cruz are no longer listed. A manager sets his own schedule in **Calendar › Settings › Account information › 🗓️ My weekly schedule** (see Dec 3 k).
- **Clicking a time in the calendar (agents and the Developer):**
  - **Inside their shift**, it opens the add activity form straight away.
  - **Outside their shift**, it asks: **Plot OT**, **Add event**, or **Event with OT**.
    - **Event with OT** adds the event and plots its time outside the shift as OT (reason required).
    - The OT is linked to the event, and its reason says which event.
- **Today's Focus** is what the welcome page shows from the calendar (tick to complete, Open to view). It is also in the Day view.
- **No visible redraw.** The add / edit / details windows and the Shift Schedule day pop-up are only rewritten when their content changed, keeping their scroll and the field being typed in. The welcome page also updates when the calendar is closed.

## Dec 3 (i): several-day events, more repeat options, tasks with their own dates, Join button, team background

- **Event over several days.**
  - The form has **Start date** and **End date (optional)**. A timed event runs from the start date and time to the end date and time; an all-day event covers every day in the range.
  - It shows on each day of the range. In the Week view, several-day and all-day items sit under the day headers, so they stay in view while scrolling.
  - The details show "Dates: … → … (3 days)".
  - Reminders come once, before the start.
- **Repeat.**
  - **Every [number]** plus a tile: Daily, Weekly, Bi-weekly or Monthly (Does not repeat and Every weekday are still there). A blank number means 1, so for example Every 3 × Weekly is every 3 weeks.
  - **Ends on** is optional.
  - The form and the details describe it in words, e.g. "Every 2 weeks on Thursday (bi-weekly)".
  - Items saved before this keep working the same.
- **Tasks with their own date and time.**
  - Each task has **Date**, **to** (optional end date), **Time** and **Reminder**.
  - A task with no date follows the event (each repeat too). A task with a date (or a date range) shows on the Tasks page on those days, and its reminder comes before its time on its first day.
- **Location or meeting link.** A pasted Teams / Zoom / Meet / Webex link turns into a **Join** button once added (＋ Add or Enter). Right-click it (or ✎ Edit) to change it; Remove clears it. The details view's Join button can be right-clicked to edit too.
- **Team background.**
  - A picture the **Developer** uploads (Settings › Appearance › **Upload for everyone**) is saved on the server and shows on everyone's calendar, live. She can remove it for everyone.
  - Anyone else's upload stays their own (kept in their browser) and shows only on their screen, over the team picture.

## Dec 3 (h): the Developer has all access; Plot OT or Add event when clicking a time

- **Developer: all access.** Arianne Escabillas (Developer) now also has the calendar's name dropdown, so she can open anyone's calendar. This replaces the Dec 3 (g) rule below, which hid it from her.
- **Clicking a time in the calendar** (a half hour in Week / Day, a day in Month):
  - **Agents and the Developer** get a small pop-up: **⏱ Plot OT** or **📅 Add event**.
    - **Plot OT** opens the OT plotting form at that time. A time inside the shift moves to right after the shift.
    - **Add event** opens the add activity form at that time.
  - **Managers** go straight to the add form, as before.
- **Clean-up.** I removed code nothing used any more:
  - the old Shift Schedule tile selection, Plot OT and reason pop-up, and Remove-selected;
  - the old calendar form chips and their styles;
  - other helpers nothing called.

  Saving, live updates and attendance are unchanged and covered by the live tests. A new live test plots OT from the calendar as an agent and checks it reaches the manager's screen within about a second.

## Dec 3 (g): dashboard tiles fixed, one event form, event details view, OT on the calendar, teams and roles

- **Dashboard tiles fixed.** The calendar's styles (its `.stat` rules among them) were reaching the dashboard's tiles and made their text overlap. They now apply only inside the calendar windows.
- **Profiles › Team.**
  - Jeff Bote (manager of both teams) and Maricar Dela Cruz (director) are not listed.
  - New option: **Dual role (Incident + Vendor Management)**. A dual-role person is in both teams and still gets incident cases from the round robin.
- **Arianne Escabillas is tagged Developer**, not Manager (Profiles and the calendar's Settings).
- **Name dropdown (whose calendar):** shown to managers only, so they can see their people's schedules. The Developer and agents see their own calendar.
- **Add / edit window:**
  - No thick colored line on top.
  - One form, no Event / Task / Reminder tabs.
  - **Event details** on top, every field labelled in words: Title, Date, Start / End time, Category, Repeat, Priority, Status, Who is this event for?, Location or meeting link, Description, Links.
  - **🔔 Reminder for this event** sits beside the event header.
  - Below it, **Tasks to do for this event**: each task has Done, Task, Due time, its own Reminder and a Remove button.
  - **Remind by:** Desktop notification and / or In-app pop-up.
- **Task reminders.** A task of an event reminds on its own, N minutes before its due time. With no due time, it is due at the event start.
- **Tasks and Reminders pages.**
  - Tasks lists the tasks of events; they can be ticked there.
  - Reminders lists the reminders of events and their tasks.
- **Opening a saved item** shows its details, not the form:
  - Header: icon, title, category / priority / status chips; Edit, Duplicate, Delete.
  - Details: Date, Time, Recurrence (with the next date), Location (with Join), Description, Attendees and the task checklist with progress.
  - Side panel: Status, Reminder (with channels), Category, Priority and Task progress. Changes save straight away.
  - Footer: Close and **Mark as completed**.
- **OT moved to the calendar.**
  - The Shift Schedule day pop-up no longer plots OT. It is view only again for agents; admins can still change the shift there.
  - The OT marker, hover details and the "OT plotted this day" list still show on the Shift Schedule.
  - The day pop-up's **📅 Plot OT in the Calendar** button opens the calendar's OT form.
  - In the add window, **⏱ Plot overtime (OT) instead** opens the same form: person (managers, the Developer and June John Cruz can pick anyone), date, start / end in 30-minute steps, and a reason (required). It shows the OT type (pre / post / far) as you go.
  - Plotted OT shows on the calendar (month / week / day / agenda) and in **Upcoming Activities**. Clicking it shows its details, with **Remove OT**.

## Dec 3 (f): compact calendar, its own font, editable shift, background picture, one simple form

- **Compact.** The calendar is drawn at 80% size and fits a 1366×768 laptop.
- **Own font.** It keeps its own font (Inter / Segoe UI) whatever font the app theme uses; a wide theme font made text overflow.
- **Editable shift.** Managers, the Developer and June John Cruz can click the shift shown on the calendar (month day, week header, day box) to change that day's shift. It saves to the Shift Schedule as usual.
- **Background picture.** Settings › Appearance › **Upload picture** sets a background for the calendar. It is made smaller and kept in this browser for this person; **Remove** goes back to the green default.
- **One short form** for adding and editing:
  - title, Event / Task / Reminder and category;
  - date and time (All day, ⚡ Urgent);
  - chips that open only what is needed: **Tasks** (a checklist inside any event, task or reminder), **Reminder** (desktop and/or in-app, on by default), **Location / meeting link**, **Links**, **Who it is for**, **Repeat**, **Notes**, **Priority & status**.

  A chip turns green when that part is set.

## Dec 3 (e): "My Calendar" look, specific people, link buttons, desktop / in-app reminders

The calendar now looks like the supplied design. It is still the full-screen window opened by the 📅 icon, and saving, live sync, sharing and reminders work as before.

**Layout.**
- **Sidebar:** Calendar · Tasks · Reminders · Settings.
- **Top bar:** Month · Week · Day · Agenda, ‹ date ›, Today, search, whose calendar (managers), your initials, ×.
- **Main card:** the view.
- **Right panels:**
  - Calendar: Upcoming Activities, My Productivity and Today's Focus.
  - Day view: Event Details with a Join Meeting button.
  - Tasks: Tasks Overview, My Tasks and Task Progress.
  - Reminders: Reminders for the day, Upcoming and Categories.
  - Agenda: a mini month, Agenda Summary and Categories.
- **Bottom:** a quote bar.

**Views.**
- **Month:** a dark-green day header; today is a green circle.
- **Week:** day cards plus a time grid (Tasks and Reminders show columns of cards).
- **Day:** a big date badge with wide event rows.
- **Agenda:** Today / Tomorrow / Upcoming groups with category, priority and status.

Clicking any empty slot or day still opens the add window. Tasks, Reminders and Agenda also have their **+ Add** button, as in the design.

**Add / Edit Activity.**
- Tabs: Event / Task / Reminder.
- Left column: Title, Description, Date & Time (All-day, ⚡ Urgent), Location, Links, and who it is for.
- Right column: Category, Priority, Status, Recurrence (with the next occurrence), Notification / Reminder, Subtasks.
- Footer: Delete / Clear, Cancel, Save.

**Who it is for.**
- **Only me** (or, for managers, the selected person's calendar).
- **Specific people:** pick names. It shows and reminds only them, plus whoever made it.
- **Everyone:** managers, the Developer and June John Cruz only.

**Links are buttons.**
- A Teams / Zoom / Google Meet / Webex link shows as a **Join … meeting** button.
- Other links show as **Open <name>** with a fitting icon.
- **Right-click** any link button to edit its name or address, or remove it.

**Reminders.** Desktop notification and/or the in-app pop-up only (no email or mobile).
- Each item has its own time and channels.
- Settings › Notification Settings turns either on or off for you; the browser asks once for desktop permission.

**Repeat.** Daily, every weekday, weekly or monthly. Each day's occurrence is shown, reminded and ticked done on its own.

**Settings** (per person): time format (12 / 24 h), default view, start of week, accent colour, and desktop / in-app notifications. The default reminder time stays manager-only.

## Dec 3 (d): calendar redesign

The calendar is redesigned to be calm and easy to skim. Everything else from Dec 3 (c) is unchanged.

- **Layout.** A clean white header holds the date, ‹ Today ›, a Month / Week / Day switch and (for managers, the Developer and June John Cruz) whose calendar. A thin legend sits underneath.
- **No add button.** Click any empty spot to add:
  - In Week / Day, a half-hour slot shows "+ 10 AM" on hover; clicking it opens the pop-up for 10:00–10:30.
  - In Month, click a day.
  - Clicking a day number opens that day.
- **Month view.** Days show the shift as a small pill, days off are softly striped, and today is a green circle. Items are coloured pills (with a 🔗 when they have a link); "+N more" opens the day.
- **Week / Day view.** The shift is a soft green band, items are rounded cards, items outside the shift get an amber dashed outline, and a red line marks the current time. The Day view has a side panel with the shift, Reports to review and Plan for the day (links and subtasks clickable there).
- **Add pop-up.** It contains:
  - a big title field, ready to type;
  - one row of type chips;
  - date and time on one line, with All day;
  - For: Me / Everyone (managers only);
  - ⚡ Urgent and 🔔 reminder chips.

  Links, subtasks and a note stay folded away behind small "🔗 Link", "☑️ Subtasks" and "📝 Note" buttons until needed. Picking a type or adding a link keeps what was typed.
- **Times.** Moving the start time moves the end with it. An end earlier than the start counts as running past midnight.

## Dec 3 (c): calendar and manager planner, schedule access, reminders, quiet managers, no white screen

**Calendar.** The 📅 icon left of the gear opens a whole-page calendar with Monthly, Weekly and Daily views.

- Each day shows the person's shift, and items outside the shift get a dashed outline.
- Item types: meeting, task, report to review, team activity, reminder, other.
- Each item can have links, plus subtasks that can have their own links. The links are clickable on the calendar and in the day view.
- An item can be marked ⚡ Urgent when it cannot move to another day.

Who can do what:

- **Everyone** can add their own items.
- **Managers, the Developer and June John Cruz** can also plan on another person's calendar, and can plot an **activity for everyone**.

Before an item starts, an important pop-up appears: 5 minutes before by default (Settings › Alerts), or the item's own setting. A manager's welcome page shows **today's planner**. Calendar items save live; subtasks ticked on two screens at once are merged.

**Shift Schedule.**

- A day with OT keeps its normal size and gets a small corner marker. Hovering or tapping it shows the plotted OT (type, time, reason).
- People plot OT on their **own** row only; other rows are view only.
- **Managers, the Developer and June John Cruz** can plot for anyone, change shifts, and manage names, roles, upload, export and add.

**Recurring Admin Tasks** can have a reminder: a time, plus the weekday (weekly) or day of the month (monthly). The owner gets a pop-up when it is due and not yet done for that period.

**Managers** no longer get every case alert. They only get alerts addressed to them by name, their calendar, team activities and announcements marked **⭐ Important** (new tick box on announcements).

**Profiles.** Each person is set as an **Incident Manager** or a **Vendor Manager**. Vendor Managers are not dealt incident cases by the round robin.

**Cases & tasks.** One **+ Add Task** sits above the three joined tabs.

**No white screen.**

- The app's frame keeps the same key, so Streamlit never rebuilds it.
- The page paints the app's background at once while loading.
- A newer version is loaded only while the tab is hidden, or after 10 minutes without use with nothing open or being typed. Nothing reloads in front of the person.

## Dec 3 (b): tabs in the case table, OT plotting fixed, OT types, OT in the round robin

**Tabs.** The case table has three tabs: **Incident Cases**, **PET Audits** and **Admin Tasks**. Each tab shows only its own items, with Open / Completed / All filters. The search box and "My Tasks" work on every tab. The separate Tasks card and its "+ PET Audit" button are gone; everything is added with **+ Add Task**.

**Closing on add.**
- A PET Audit window closes as soon as the audit is added.
- An IM Task (Aruba or Juniper) closes the form when added. A pop-up shows who the case was assigned to, or that it is waiting in the Queue, with an **Open case** button.

**Admin Task duration** can be:
- **Hours**: 1 point per hour, ½ hour minimum.
- **Days**: 4 points per day.
- **Weeks**: 15 points per week.
- **Months**: 50 points per month.
- **Recurring**: daily, weekly or monthly, with hours each time. The subtasks start fresh every period, and each completed period counts.

All point values can be changed in **Settings › Timezone & Data**.

**OT plotting fixed.** The **Plot OT** and **Save OT** buttons were invisible: their purple colour was missing from the page's prebuilt stylesheet, so they showed as white text on white. Agents also could not click the schedule at all, because it was rendered with `pointer-events-none` for non-leads.

**Who can do what on the schedule.**
- Everyone signed in can click any day, plot or remove OT with a reason, and change that day's shift in the pop-up.
- Names, roles, upload, template, export, adding and removing people are only for the **IM Manager, Developer and June John Cruz**.

**OT type.** Every OT block is labelled on the tiles, on the schedule (⏱ PRE / POST / FAR), in the OT report and in the Excel file (an OT Type column plus hours per type):
- **Pre-shift**: ends within 1 hour before a shift.
- **Post-shift**: starts within 1 hour after a shift ends.
- **Far from shift**: anything else, including a day off.

**OT in the round robin.** A person on OT who is signed in can be dealt cases by the round robin. Their cases are not handed over during the OT; the end-of-shift Unavailable status is lifted while the OT runs, and auto sign-out waits until the OT is over. When the OT ends, the usual end-of-shift hand-over applies.

**Log-in.** A sign-in during pre-shift OT counts as the log-in of the shift that follows, even when the OT starts more than 2 hours before the shift.

## Dec 3: Add Task (IM Task · PET Audit · Admin), Juniper, OT calendar, scorecard, attendance

**+ Add Task** opens a chooser:

- **IM Task** (team leads) opens the case form with two case types.
  - **Aruba** is the current entry, with the SFDC Case ID (stored as Foundation).
  - **Juniper** asks for the Juniper Case #, Task # and Priority / Severity. The case starts at **PSE/JTAC**, and its next and last station is **FULFILLMENT**. Juniper has its own SLA table in **Settings › Stations & SLA**.
- **PET Audit** records:
  - the PET reference;
  - Dispatch Template Complete (Y/N);
  - the Maintenance Window (start; end only if available);
  - Lift Order date/time and Part Delivery ETA;
  - the Vendor, picked from the list uploaded in **Settings › Timezone & Data**, next to the account list;
  - Work Order Hold request date/time;
  - the Work Order Hold reason (SC / FE / STORE / MW), plus a note.
- **Admin Task** has a name, owner, duration, status and a checklist of subtasks. The progress bar follows the ticks, and the task completes when every subtask is done.

Open and completed tasks are listed on the dashboard's **Tasks** card. Tasks save live: two screens editing the same task keep each other's subtasks and ticks.

**Productivity.** A case counts once per day it was updated. A completed PET Audit adds **1 point**. A completed Admin Task adds **1 point per hour** of its duration (½ hour minimum). Both values can be changed in **Settings › Timezone & Data**. Follow-through still uses cases only.

**OT calendar.** Click any day on the Shift Schedule to see that person's day in 30-minute tiles (shift hours marked).

- Pick the free tiles, then add a reason. Neighbouring tiles become one OT block.
- Plotted OT shows on the schedule as **⏱ OT**.
- Leads can also change the shift for the day there.
- **Reports › 🕒 OT report** lists OT by person and every block. Its formatted Excel has two sheets: *OT Summary* (with a chart) and *OT Details*.

OT is informational: it does not change who gets cases.

**Scorecard.** New KPI *Station SLA met*: hand-offs on time ÷ hand-offs. Weights:

| KPI | Weight |
|---|---|
| Follow-through | 20 |
| Due misses | 15 |
| Time to acknowledge | 10 |
| Productivity | 20 |
| Open reminders | 10 |
| Station SLA met | 10 |
| Attendance | 15 |

A KPI with no data shares its weight with the others. Each card shows the task points and OT hours.

**Attendance.** Screens left open on an older version never ran the earlier fixes. Now:

- Every open page reloads itself, at a quiet moment, when a new version is deployed.
- The log-in of the shift is saved by the server in the same write as the sign-in, so it cannot be lost.

**Saving.** A save can be replaced by the next message before the server reads it. It is now sent again within about a second, where before it waited 10 seconds. The server never applies the same save twice.

Case Details (CE, parts, MW) stay optional to close and are still shown and editable on cases linked to PET.

## Dec 1: Aruba and AT&T removed as case types

The add-case form no longer offers Aruba or AT&T: a new case is entered with its **SFDC Case ID** (Foundation). The
Aruba case number, the AT&T case number and the RITM (asked for Aruba cases) are no longer needed to close; the RITM
field on older Aruba cases is marked *(optional)*. Older Aruba / AT&T cases keep their numbers and fields. Bulk upload is
unchanged.

## Nov 26 (d): Case Details optional to close, cute look, Queue count

* **Closing**: the Case Details section is no longer required to close, for troubleshooting only and onsite / RMA cases
  alike: model number, account name, store number, lift, Cabling/HOD, part ordered / delivered, CE arrival and the
  maintenance window are marked *(optional)*. Case Information is still needed: severity, status, SFDC case ID, RITM, and
  the Aruba / AT&T case number. The station rule stays: closed at PSE when troubleshooting only, otherwise at FULFILLMENT.
* **Cute look** (dashboard, modals, notifications), following the theme colours of Settings › Theme:
  * a rounded font (Nunito, now the default font; Inter and the others are still in Settings › Theme) and a dotted pastel
    background;
  * bubbly tiles and panels that lift and wiggle on hover, candy buttons that press down, soft inputs and pastel table rows;
  * pop-in modals with a frosted backdrop and a dotted, wavy header. SLA alerts keep their red / amber glow;
  * toasts as a pill with **Logi**, a little original helper (a frowning Logi for "could not / please" messages, mint for
    saved / done), plus Logi with a greeting bubble next to Operations Overview (click for the next tip);
  * all motion stops when the device asks for reduced motion.
* **Queue**: the Queue card shows only how many cases are waiting (no case numbers).

## Nov 26 (c): Incident Managers & Status counts, statuses lost, first sign-in

* **Counts**: the Available / Unavailable tiles now count agents the way the list shows them. *Available* = on shift,
  Available and logged in. *Unavailable* = Unavailable plus Absent (on shift, not logged in), shown as "incl. N absent". The
  IM POC (no cases) is in neither. Before, everyone not set to Unavailable was counted as Available, including agents who
  had not logged in.
* **Statuses lost**: every agent's status is stored in the one `config/staff` document, and each screen saves the whole
  document. When two agents changed status at about the same time, the second save put back the first agent's old status
  (seen as wrong Available / Unavailable on other screens). Each status change now carries its time (`stTs`), and the
  server keeps the newer status of each person when the document is saved (`staff_keep_status`). Schedule edits are not
  affected.
* **First sign-in**: `avail/<person>` kept only the last sign-in, so the first log-in of a shift was lost when an agent
  signed in again. The server now keeps every sign-in (`ins`, about 40 days). The log-in of a shift is the earliest
  sign-in in its log-in window: the screen that runs the hand-over writes it (and corrects a later one), even when the
  agent's own log-in write never arrived. The Incident Managers list shows *Logged in hh:mm* under each available agent.
  Sign-in times use server time.

## Nov 26 (b): attendance, agents signed in but shown Absent

The causes found, all fixed:
* **HPE e-mail sign-in with the name written differently** from the schedule ("Sabile, Karen", "Ma. Karen Sabile"): it
  signed in as a "member", so no log-in was ever recorded. Names now match in any order and with extra names, the HPE
  e-mail address (karen.sabile@hpe.com) is used too, and a member sign-in is re-checked while signed in.
* **Signed-in name no longer on the schedule** (schedule re-uploaded with another spelling): matched again.
* **Waiting for data**: the log-in waits at most 15 s for the saved attendance and the team timezone, then is written. The
  server keeps the first log-in of a shift, so this can never replace an earlier one.
* **A log-in write that did not reach the server**: sent again every 30 s until the server copy is seen.
* **Proof of sign-in**: every sign-in also writes the sign-in time (`avail`). A sign-in during the shift's log-in window
  now counts as logged in on every screen (not Absent, gets cases). The screen that runs the hand-over writes the missing
  log-in from it, and a shift is marked Absent at EOS only if there was no sign-in at all.

## Nov 26: Troubleshooting only closes at PSE, separate SLA tables, developer return

**Closing.** *Troubleshooting only* ticked: the case ends at PSE and is closed there. There is no transfer from PSE (no
ARCH, PET, SUPPLY CHAIN or FULFILLMENT), and those four case-owner fields are greyed out ("Not needed (troubleshooting
only)"). The maintenance window, Part ordered, Part delivered and CE arrival are greyed out and marked
"not needed (troubleshooting only)", and are not required to close. Not ticked: the normal process. The case goes through
the stations and is closed at FULFILLMENT; until then the button reads "Close case · transfer to FULFILLMENT first".
These fields stay required as before. Canceled cases can be closed in any station.

**SLA tables.** Settings › Stations & SLA has two tables, each with a column per SLA profile (Standard, 4hr / 6hr Call to
Repair, Next Business Day):
* **Onsite / RMA SLA**: every station (as on Nov 24; Standard = the station SLA).
* **Troubleshooting only SLA**: WFM, CARE and PSE, with a *Total to PSE*. Stored as `config/stations` `pt`. Suggested
  minutes:

| Station | Standard | 4hr CTR | 6hr CTR | NBD |
|---|---|---|---|---|
| WFM | 15 | 20 | 30 | 60 |
| CARE | 15 | 40 | 60 | 120 |
| PSE | 30 | 180 | 270 | 1260 |
| **Total to PSE** | 1 hr | 4 hr | 6 hr | 24 hr |

A case uses the table that matches its tick box. Ticking or unticking switches the SLA of the station it is in now, and
the history says so (for example "PSE SLA 180 → 30 min (Onsite / RMA SLA)"). Finished stays keep their SLA.

**Developer: return to a station.** For developers only (e.g. Arianne Escabillas), the Station & SLA card has
*🛠 Developer · return to a station* (station, reason required, Return case):
* back to the station the case came from, with *Undo the transfer* (default): that stay continues, with its clock running
  from when it first entered. The wrong stay is removed.
* any other station (or undo unticked): the wrong stay stays in the history as **↩ Corrected**. Its time shows, but it is
  not counted as met or missed (case, SLA report, station stats). The clock starts in the chosen station.

Every return is written to the case history as *Station returned*, with the reason.

## Nov 24: SLA profile per case, hand-over Queue, log-in time

**SLA profiles.** Every case has an SLA profile (case field `slaP`): *Standard* (the station SLAs used until now),
*4hr Call to Repair*, *6hr Call to Repair* and *Next Business Day*. Each profile has its own minutes per station, edited in
Settings › Stations & SLA (stored with the station settings in `config/stations` as `pm` and `defP`). Suggested minutes:

| Station | Standard | 4hr CTR | 6hr CTR | NBD |
|---|---|---|---|---|
| WFM | 15 | 10 | 15 | 30 |
| CARE | 15 | 15 | 20 | 60 |
| PSE | 30 | 30 | 45 | 120 |
| ARCH | 30 | 20 | 30 | 60 |
| PET | 45 | 45 | 60 | 180 |
| SUPPLY CHAIN | 30 | 30 | 45 | 240 |
| FULFILLMENT | 120 | 90 | 145 | 750 |
| **Total** | 4 hr 45 min | 4 hr | 6 hr | 24 hr |

* The profile is picked in the add-case form (default: *SLA profile for new cases* in Settings) and can be changed in the
  case's Station & SLA card (written to the case history). The station clock, the 60 / 80 / 100 % alerts, Met / Missed,
  the station tiles' list rows and the SLA report all use the case's own minutes. A finished stay keeps the SLA it had.
* The cases list shows a small tag (4H CTR, 6H CTR, NBD) next to the station; Standard shows none.
* SLA report: an *SLA profile* filter, an *SLA Profile* column (screen and Excel), and the report builder field
  *SLA Profile*. The summary's SLA column shows the profile minutes, or "varies" when the cases have different profiles.
* NBD runs on the clock like the others (minutes per station). Counting business hours only is not part of this change.

**Hand-over Queue.** At an agent's EOS, if no agent is online (on shift, Available, not within 30 min of their own EOS,
logged in), their open cases (Customer Hold cases included) now go to the **Queue** (`owner: "Queue"`, `qho` = who left)
instead of staying with the agent who left. The screen that runs the hand-over assigns them as soon as an agent is
online, split equally like any EOS hand-over (they count as hand-over cases). New cases that arrive with nobody online
already waited in the Queue (round robin). The Queue is shown under the station tiles (case, station, reason, waiting
time). A case whose owner is no longer on the shift schedule (renamed or removed) is handed over the same way. Before, it
was never moved.

**Log-in time (attendance).** The log-in of a shift is the time the agent signed in, in server time. It is written once
the saved attendance has loaded, and a later sign-in (page reload, second device) never replaces it. The server also keeps
the earliest log-in of a shift (`att` documents) and never lets an "absent" mark erase a log-in.

## Nov 22
* **Linked PET cases follow PET on their own.** Every few seconds IM•LOGIC asks which linked PET cases were saved in PET
  since its last check (PET stamps each save) and applies only those (`pet_sync`). A maintenance window start or end,
  CE arrival, part dates, status or checklist changed in PET after linking now shows in IM•LOGIC within about 6–10 s,
  also on a case that is not open, with one history line per change. (Before, IM•LOGIC re-read PET only when the case
  was opened, at most every 2 minutes, so a window entered in PET later did not show.)
* **Messages between IM•LOGIC and PET Station:** a recorded thread per linked case, in the PET Station lookup card
  (💬 *Messages with PET*). PET's replies show within a few seconds, a 💬 badge marks new PET messages on the dashboard
  row, and both directions are written to the case history. The thread is kept in the PET database
  (`im_pet_bridge.py`, shared unchanged by both apps). PET's side: see [`pet_bridge/README.md`](pet_bridge/README.md).
  The IM•LOGIC database user for PET (`PET_MONGODB_URI`) needs write access to the PET database for this.
* **More PET-only code removed:** the built-in sample schedule no longer lists the PET agents (only June John Cruz and
  Jeff Bote until the IM shift schedule is uploaded); PET's *coordinator* wording is now *IM POC* everywhere on screen
  (stored keys unchanged); the simulation announcement says IM•LOGIC; code that was never used is gone.
* Real time re-checked on the live test host: a change shows on another screen in about 0.6–0.75 s, in place.

## Real time without visible redraws (Nov 21)
* **In-place screen updates.** The dashboard, the open case and Settings are no longer rebuilt when data changes: the new
  content is compared with what is on screen and only what differs is changed (`domSet` in the page). The box being typed
  in, typed text not saved yet, scroll positions, open drop-downs, hover and animations stay as they are.
* **Faster updates from other screens:** while a page is in use it asks the server for news every 0.4 s (idle or in a
  background tab once a second, as before). Measured on the live test host: a change shows on another screen's open case
  in about 0.6 s and on its dashboard in about 0.75 s (it was 1.1–1.3 s). Saves are sent at once, as before.
* **The open case follows other screens while you type elsewhere in it**; it waits only 0.6 s after a key press, or while a
  drop-down / date picker is open.
* **Saved as you type:** station owner names are saved while they are typed (one history line when the field is left);
  text in *Log an update* and the hand-off note is kept on the device while typed, so a refresh or a lost connection never
  loses it (it comes back when the case is opened and is cleared once added).
* **Refresh in the background:** *Clear cache and refresh data* (Settings → Timezone & Data) clears this browser's copies
  and reads everything again in place — the page is not reloaded. Reconnecting to the database is done by the server in
  the background, as before.

## Fixes (Nov 21)
* **Nothing is lost when several people save the same case.** A save writes only the fields that screen changed (never an
  older copy of a field someone else changed), and lists — checklist, work orders, maintenance window updates, status
  history — are merged item by item on the server (`__base` in a patch, `arr_merge` in `streamlit_app.py`). Before, two
  people adding checklist items close together could wipe each other's item, which looked like only one person
  (e.g. the IM POC) could add items.
* **Real time in the open case.** Changes from other screens now show in an open case even while the cursor sits in a
  box; the redraw waits only while someone is actually typing (1.5 s) or has a drop-down / date picker open. Typed text
  and the cursor are kept.
* **The schedule is never reverted.** Every staff save merges the newest saved schedule with only what that screen
  changed; no screen saves before the shared schedule has loaded; a newer schedule that arrived during a save is taken
  right after it; a save that never answers stops blocking after 20 s.
* **Settings keeps its scroll position** (sideways and up/down) when data from other screens redraws the open tab.
* **Agents are detected when they sign in with their HPE email**: someone on the shift schedule is signed in as that
  agent (or manager), not as a plain team member, so attendance, Available, hand-overs and new cases see them. Name
  spellings with different case, accents or a middle name are matched to the schedule (first + last name, when unique).
* **Maintenance window from PET:** read from `mw` {s,e} or {start,end}, `mws`/`mwe`, or the dates typed in PET but not
  saved there yet (PET draft). Database dates, text dates and seconds are all converted; an empty PET window never
  clears the IM window.
* After deploying, **refresh every open IM•LOGIC tab** so no screen keeps running the older code.

## PET-only items removed
* Built-in name merges (*Arianne May Escabillas → Arianne Escabillas*, *Bonnylet → Bonylett Manalo*). Managers can still
  record two spellings of one person in Settings → Profiles → *Same person, two names*.
* PET's front-row managers (Joerolyn Franquelli, Jose Teves): no longer built-in managers or fixed seats, and the
  *Quiet alerts* list starts empty.
* The PET team photos (login picture, mobile picture, side strips) — about 0.7 MB smaller page.
* PET greetings in the seasonal countdown now come from the Incident Management Team; the test alert uses `IM-TEST-0001`.
* The built-in sample schedule (used only until a schedule is uploaded) — removed Nov 22.

The older notes further down this file describe the PET Station app this was built from.

## Tests
```bash
python -m unittest discover -s tests -v
node tests/shim_integration.js      # PET engine end to end
python tests/live_host.py . 8765 &    # then: node tests/live_realtime.js 8765 ; node tests/live_pet_sync.js (see file) ; node tests/live_bridge.js (see file) ; node tests/live_sync_fixes.js 8765 ; node tests/live_race.js 8765
node tests/stations_sync.js         # stations (incl. PSE), moves, owners, PET pull (checklist + alarms), Customer Hold, updates, SLA settings, templates across two screens
```

# Inherited from PET Station (PAT)

Everything below is the PET Station behaviour IM•LOGIC is built on (the page file is now `web/im_logic.html`, the default database `im_logic`).

```
Browser ── Streamlit page ── component (web/pet_station.html + web/shim.js)
                │  requests ride on the Streamlit connection (about once a second, instantly on a save)
                ▼
        streamlit_app.py  ──►  MongoDB Atlas (database "pet_station")
```

* `streamlit_app.py` holds everything on the Python side: Atlas connection, storage, sync protocol and the page.
  There is no separate API server and the browser never talks to MongoDB, so it works on Streamlit Community Cloud.
* The HTML app is PAT (PET Automation Tool). `web/shim.js` gives it the storage it expects, backed by MongoDB: cases, checklists and
  documentation, orders, revisits, activity history, announcements and acknowledgements, mentions/notices, shift
  schedule, alert settings, required checklist items, profile password hashes (`config/profileHashes`) and the shared alert audio.
* Live updates: every reply carries a change counter per collection; a screen refetches only what changed.
* Not saved on purpose: simulation data and per-device preferences (signed-in profile, volume, device-only audio).

## Run

```bash
pip install -r requirements.txt
cp .env.example .env          # set MONGODB_PASSWORD to your Atlas database user's password
streamlit run streamlit_app.py
```

In Atlas, open **Network Access** and allow your IP address (use `0.0.0.0/0` while testing; on Streamlit Community Cloud
you need that, since its IP changes).

The sidebar shows the storage status. The app itself stays quiet when saving works; a small badge at the bottom-left appears only if MongoDB is not connected or a storage error occurs.
If MongoDB drops out or is briefly unreachable, the app keeps working and reconnects by itself (see *Connection
resilience* below); nothing typed is lost. Only a configuration problem (wrong password, bad connection string) makes it
fall back to memory only (nothing is saved); fix the setting and press **Retry connection**.

**Streamlit Community Cloud:** App settings → Secrets, same values as `.streamlit/secrets.toml.example`.
Never commit `.env` or `secrets.toml`.

## What's in the app

* **Cases:** Add Case asks whether you are entering an Aruba, AT&T or Foundation case, plus the day/time the case was received on the PET queue. A Foundation case is entered with its **SFDC Case ID** (that is its case ID) and its case detail has the SFDC Case ID only, no RITM. Inside the case: severity beside the Case ID, case status (FE Name, Tracking Number, Service Window, Scheduled, TR2, Resolved), multiple SFDC Case IDs, RITM number (Aruba), model number, lift required, maintenance window (start and end can be edited; every edit is written to the case history), part ordered / part delivered / CE arrival times. Closing needs all of these, then asks whether the SLA was met or missed (with the responsible party if missed). A RITM reminder pops up after closing.
* **Reports (Settings → Reports):** styled weekly Excel report, a report builder (choose, rename and reorder columns, save templates) and a dashboard with graphs.
* **Timezone and Data:** Settings → Timezone and Data sets the timezone for case times and the shift schedule (shared by everyone; a manager/coordinator changes it). Default is each device's own timezone.
* **Account names:** the same tab holds the account list. A manager/coordinator uploads an Excel or CSV file (one account name per row in the first column; a header row, blanks and duplicates are skipped; a template can be downloaded) and it replaces the previous list. The list feeds the optional **Account name** dropdown in Add Case and in Case Details (the account can be changed later and is logged). Accounts already saved on cases are kept if the list is replaced. The list is stored in the shared database as `config/accounts` (or on the device in local mode). Account Name is also available as a column in the report builder.
* **Bulk case upload (Timezone and Data → Upload cases):** a manager/coordinator uploads an Excel/CSV file; *Template* downloads `PET_Bulk_Case_Entry_Template.xlsx` with every case field plus the **case type** (Aruba / AT&T / Foundation), dropdowns and an Instructions sheet. Case type, case number (SFDC Case ID for Foundation), account name (must be in the account list) and the received time are needed per row; the rest is needed before a case can be closed. A preview lists rows with problems (skipped). **Only one reminder alert is created for the whole upload** and the new owners get **no assignment notification**.
* **Real account names:** accounts in the app/database are pseudonyms. Put the real names in Streamlit secrets as an `[ACCOUNT_REAL_NAMES]` table (`"Pseudonym" = "Real name"`, see `.streamlit/secrets.toml.example`) or as JSON in the `ACCOUNT_REAL_NAMES` variable. When an Excel report is downloaded the server swaps pseudonyms for real names (only for the accounts in that report); the screen, preview and database keep pseudonyms.
* **Same case number, several SFDC IDs:** in a bulk upload, rows that share an Aruba (or AT&T) case number are combined into one case holding all their SFDC IDs (blank fields are filled from the later rows; a different account on the same number is rejected).
* **Daily trend report (Reports → Daily trend):** created vs closed per day with pending cases at end of each day (chart + table), SFDC IDs received per day, average time to close, pending cases by age, and how long each case stayed in every bucket (average, longest, and a per-case table; the Excel timeline has one row per SFDC ID). *Download Daily Excel Report* gives three sheets (Daily trend with the chart image, Time in bucket, Case timeline) with real account names. Status changes are now timestamped (`sh` on the case); cases whose status was set earlier show their whole age in the current bucket.
* **One row per SFDC ID:** in the weekly report and the report builder (when the SFDC/HPE Case ID column is included), a case with several SFDC IDs gets one row per ID; the other columns repeat and the case count stays per case.
* **Layout:** the Settings window is wider so all tabs (including Reports and Simulation) sit on one line (they scroll sideways on a narrow screen). The case table starts with the **Account Name** column and no longer shows the revisit reason (just a Revisit badge). The weekly report lists the **AT&T Case Number** right after the account name.
* **Balancing at sign-in only:** when an agent signs in mid-shift and holds at least 2 fewer cases than the busiest agent on shift, cases move to them until the counts are within 1. It happens once, at sign-in; an agent who later has fewer cases because they completed some is not topped up. Untouched cases (newest first) move before worked ones, cases with a due reminder or a manual transfer are never moved. Balanced cases raise no new-case alert.
* **Weekly report:** **Account Name** is the first column and every report view can be filtered by account.
* **Agent case counts:** the Agent Status panel shows how many cases each agent was assigned today. A case counts for the agent it was first assigned to, even if it is transferred at end of shift (EOS agents who got cases stay listed). An agent who had a shift yesterday, got no case then and none today is marked ★ Priority and gets the next case first.
* **EOD support:** staff whose name, role or shift contains "EOD" are not listed in the Agent Status panel or counted in Available/Unavailable.
* **Closing:** account name is now also required before a case can be closed.
* **Instant load:** all saved data is sent with the first page render, so the dashboard fills immediately.
* **Case ownership:** marking yourself *Unavailable* only excludes you from new assignments; your open cases stay with you. The only automatic transfer is when the owner reaches the end of shift (EOS) set in the shift schedule; managers/coordinators can still transfer a case by hand.
* **Alarms:** every reminder rings twice, a warning before the ETA (editable, default 5 min) and again at the ETA.
  Agents can press *Later* to snooze (editable, default 5 min). Only alarms that trigger while a screen is open are
  shown; nothing old is replayed after a refresh or when someone opens the app.
* **Sounds:** one sound per alert type (Settings → Alerts), used by every alert including the simulation.
  A sound stops the moment its alert is closed, acknowledged or completed. No sound is embedded in the app.
* **Simulation:** runs only on the screen that started it and writes nothing to the database.
* **Shift schedule:** the PET Team layout (names in column A, SUN–SAT across the top, a time / OFF / PTO per day).
  The *Template* button downloads `templates/IM_Shift_Schedule_Template.xlsx` from the repo (the server reads the file on every download): to change the template, replace that file on GitHub and redeploy. A built-in copy is only used if the repo file cannot be reached.
* **Shift schedule saving:** every change (new person, name, role, each day, availability, delete, upload) is written to `config/staff` at once; a late echo of an older save can no longer overwrite a newer edit. *Export current* produces the same look as the template (dark header, orange/green shifts, pink OFF, dark-green PTO).
* **Checklist:** *Acknowledge* opens the alarm form (documentation required) for required items and for any item that has a reminder; +1 min / +5 min / +15 min / +1 hr add up on each click; the add field clears after adding.
* **Maintenance window:** enter the start first and set the end later (closing needs the end). Once a window exists, **Update maintenance window** records a new current window (as many times as needed): the original window and every earlier update are kept and shown as Original / Update 1, 2… / Current, and all of them appear in the report for RCA. **Edit maintenance window** only corrects the current window in place (typos).
* **Announcements:** there is no separate recipient picker: write `@everyone` to notify the whole team, or `@mention` specific people from the shift schedule (an announcement needs at least one of the two), tag cases, paste or upload images and GIFs (shared assets), emoji picker.
* **Sign-in:** a new sign-in starts clean; alerts queued or sent before it are not shown.
* **Dashboard:** header, "Operations Overview", stat cards (Total / Active / Due Reminders / Completed), the PET Cases table and the Agent & Agent Status panel follow the supplied design. Cases are sorted by next reminder (nearest first, no-reminder cases last) and the table has its own scroll bar. Filters for status, owner and reminder sit above the table.
* **Records:** only case updates are recorded (the Action History button was removed; `act` keeps case updates only).
* **Theme:** a shared image skin now travels inside `config/theme` itself (compressed), so other screens no longer download it separately; the base font is 14px.
* **Login page:** the app opens on this page when no profile is saved; a refresh keeps the signed-in profile (it is checked against the schedule/accounts first), and the header shows the profile in use. The team picture (a web picture and a mobile picture, with the sides filled on wide screens) is the way in. Every face is clickable. There is no close button: the dashboard can only be reached by selecting a profile or signing in (HPE email).
  * The two faces in the front are the managers: the woman is **Joerolyn Franquelli**, the man is **Jose Teves**. They are always in the shift schedule as managers and cannot be removed from it.
  * Any other face starts without a name. Clicking it asks only *Whose face is this?*: pick your name from the **shift schedule** (names already claimed are hidden) and the face becomes your profile for everyone; you are signed in straight away. Claims are stored in the `seat` collection.
  * From the next login, clicking your claimed face asks whether you want to add a password (*Not now* / *Set a password*; it asks again next time while none is set). Once a password is set, clicking that face shows a password pop-up every time before the profile opens. Password hashes stay in `config/profileHashes` (same as before).
  * *Sign in with HPE email* and *Sign up* (under the picture) are for people who are not on the shift schedule: sign up with full name, `@hpe.com` email and a password, then sign in. Accounts are stored in the `acct` collection. A name that is on the shift schedule cannot sign up; those people click their face. Members can see all cases but have no manager/coordinator rights.
  * The chosen profile is remembered on the device and changes only when another profile is selected (profile button in the header → login page).
* **Coordinators:** the old shared *Coordinator* profile is gone. A manager gives the coordinator role to a profile that already exists (a claimed face or a signed-up account) in *Settings → Profiles*; there can be several coordinators and only a manager can assign or remove them (`config/coordinators`). A coordinator keeps their own profile and gets the lead rights (add cases, edit the schedule, required checklist, reports, shared theme) and receives the coordinator alerts. The role changes on a signed-in screen as soon as the manager changes it.
* **Settings → Profiles** (manager / coordinator): list of profiles with their face, password and coordinator box; managers can also release a face, clear a profile's password or delete an account.
* **Mobile:** compact header, 2x2 tiles, stacked cases and agent panels, page scrolls normally and the case table scrolls sideways.
* **Case modal:** laid out as in the supplied design (priority / case ID / severity / status bar, owner card, Case Information + Transfer Details, Case Details, Work / Part Orders, Revisit, Checklists, Case History). The maintenance window end is optional but required to close the case. The simulation seeds a case with a start-only window and an announcement with a mention and case tag, and the Available / Unavailable toggle works for the simulated agent (restored when the simulation stops).
* **Date / time picker:** every date, time and date-time field opens a calendar with a searchable time list (type `9:30`, `930` or `9:23 AM`) and OK / Cancel / Now / Clear buttons. A maintenance window may start and end at the same moment.
* **Required checklist alerts:** in Settings > Required checklist every item has an alarm time (minutes after the case is added, with +1 min / +5 min / +15 min / +1 hr buttons that add up). The first item always keeps an alert; the others are optional. Stored in `config/requiredItems` as `{text,min}` (older plain-text items still work).
* **Theme on pop-ups:** colour themes and the image skin also apply to the pop-up modals (overlay tint, buttons, section headers, announcement colour; the image skin appears behind the pop-ups and in the case / settings headers). The default theme keeps the original pop-up look.
* **Theme (details):** Settings → Theme. Colour presets, a custom colour, an image skin (the app takes the image's colours) and
  font/size. A manager/coordinator can apply it to everyone; anyone can still use their own on their screen.

## Welcome page

After a sign-in (not after a refresh, which still opens straight on the dashboard) a welcome page greets the owner of the
profile. It uses the shared theme / skin that was uploaded for everyone and shows the face the person selected on the
team picture as their profile picture (initials if no face was selected). It lists what was missed while away:

* unread **mentions and case notices** (with a "Got it" button), **announcements** not yet acknowledged (opens the normal
  announcement pop-up), cases **assigned or handed over** since the last visit, **reminders due**, **high-priority** open cases;
* **Your day**: open cases, reminders due, high priority, cases today, today's shift and the "first in line" priority;
* managers / coordinators also get a **Team snapshot**.

Items that arrived after the last visit carry a NEW tag; the page updates live while it is open. "Last seen" is kept on the
device every 30 s and in the shared data (`seen` collection, one small document per person) every 5 min.

## Shift rules, availability and case table

- **Auto sign-out:** an agent who forgot to sign out is signed out automatically 20 minutes after their end of shift (EOS). Managers and coordinators are not affected.
- **Hand-over at EOS:** when an agent reaches EOS all their open cases are handed over at once to the agents on shift by the schedule (not within 30 min of their own EOS, not unavailable), evenly by workload. Off-shift agents never receive cases. If nobody is on shift, the cases wait for the first agent to start.
- **Manual hand-over and the queue:** an agent within 60 min of EOS can hand over all open cases; they go evenly to the agents on shift now. If nobody else is on shift the cases leave the agent and wait under the owner **Queue**, and go to the next available agent on shift automatically. New cases go to an agent on shift, or one whose shift starts within the hour; otherwise to the Queue.
- **Canceled status:** part ordered, part delivered and CE arrival times are greyed out and not required to close. **Cabling/HOD** tick box: part ordered and part delivered are not required.
- **New case entries:** a newly added case shows in bold with a blinking red **New** beside the case number and sits at the top of the case table (newest first), followed by cases ordered by the closest reminder. It turns regular once its owner opens it.
- **No new cases near EOS:** an agent within 30 minutes of EOS is not assigned new cases. If nobody else is on shift, the case goes to the next agent to start.
- **Unavailable reason:** switching to Unavailable asks for a reason (Break, Lunch, Coaching, Admin, Other; Other takes a short note). The reason shows in Agent Status and in Settings.
- **Case table:** 100 cases per page with Previous / Next. The search box still searches every case, on any page.
- **Welcome page:** also lists cases assigned back or handed over to you; cases with a reminder are highlighted (red when due, amber when upcoming).
- **Maintenance windows:** besides Update and Edit, a case has **Add new maintenance window**. There is no limit; the newest window is the current one and every earlier window is kept (listed as Original, Update n, Window n in the case and in reports).
- **Hand over before EOS:** an agent within 60 minutes of EOS (or up to 2 hours after) sees a banner to hand all open cases to the agent scheduled to be available next (two clicks to confirm). The receiver gets one summary notice.
- **Alerts are shown once:** reminders, announcements and mentions that were already shown or acknowledged are remembered on the device and are not replayed after reopening. Acknowledgements and face claims also stay put while the server is still saving them.
- **Live counts:** "Cases today" in Agent Status updates in real time; changed data is pushed with the reply instead of a second fetch.

## Settings

| Variable | Meaning |
|---|---|
| `MONGODB_URI` (or `MONGO_URI`) | connection string, default `mongodb://localhost:27017` |
| `MONGODB_PASSWORD` | replaces `<db_password>` in the URI (URL-encoded for you) |
| `MONGODB_DB` (or `MONGO_DB`) | database name, default `pet_station` |
| `PET_APP_PASSWORD` | optional password asked before the app is shown |

Each app collection (`cases`, `act`, `ann`, `acks`, `mentions`, `seat`, `acct`, `config`) is a MongoDB collection of the same name.
Shared audio is in `_assets` (max 10 MB) and live-update counters in `_meta`.

## Notes

* Concurrent edits are last-write-wins per saved field (the app patches only changed fields).
* Profile passwords are salted hashes stored in `config/profileHashes`; they identify people inside the app but are
  not server-side authentication. Use `PET_APP_PASSWORD` (or SSO in front of Streamlit) to restrict access.

## Speed and live updates

* The browser checks for changes about once a second and sends one message at a time, so a slow connection cannot
  cut a save off. Saves go out at once and are answered in the same run.
* The server keeps the change counters and the last read of each collection in memory: the once-a-second check and a
  re-read of unchanged data do not wait for MongoDB. Every write updates them immediately (counters are also re-read
  from MongoDB every 2 seconds).
* The dashboard only rewrites a panel when its content changed, and a hand-over of many cases redraws once.
* Checklist / revisit documentation keeps its line breaks and paragraph spacing (saved, shown and exported).
* After updating `streamlit_app.py` or `web/shim.js`: **Reboot app** in Streamlit and hard-refresh the browser.

## Test

```bash
python -m unittest discover -s tests -v   # store, requests and sync protocol
node tests/shim_integration.js            # real app + shim + Python bridge, two simulated browsers (needs Node)
node tests/feature_checks.js              # schedule saving, export, acknowledge, reminders, maintenance window, announcements, sign-in
node tests/slow_server.js                 # saves and live updates against a slow, Streamlit-like server (DB_MS=250 for slower)
# optional, needs Playwright + Chromium: two real browser screens against the real bridge
python tests/live_host.py . 8765 &  node tests/live_browser.js 8765
```

## Login page, seasonal design and sign-in timeout

- **Team picture:** new web and mobile pictures. June John Cruz (Vendor Management) stands at the back and has his own fixed face with the same access as a manager. Every earlier face id is kept, so faces that were already claimed stay claimed.
- **Login page (DIY):** Settings → Theme → Login page (DIY), for managers only. Upload a web picture (and, optionally, a mobile picture), drag a box over each face or object, and either fix it to a profile or leave it for an agent to claim. Saved in `config/landing`, with the pictures in the asset store, so no code change is needed. Boxes moved from the current picture keep their claims. "Use the built-in team picture" switches back.
- **Seasonal theme & effects:** Settings → Theme → Seasonal theme & effects (changed by managers only; everyone else sees it read-only). Managers choose Christmas, New Year, Valentine's or Halloween and the yearly dates (default Christmas, Nov 1 to Dec 31). The design shows only between those dates and disappears on its own afterwards. Christmas adds string lights on the header, falling snow, a Santa hat on the logo, candy-cane trim on the panels, a tree with the agents' names on gifts and a countdown on the welcome page, a waving Santa in announcements, and Santa's sleigh pulled by elves across the cases table every 10 minutes. Each extra can be switched off; anyone can hide the effects on their own screen. Saved in `config/season`.
- **Sign in again after 8 hours idle:** after more than 8 hours without any click, key press or scroll, the app signs the person out (or does not restore the saved sign-in when it reopens), so the welcome page shows what changed when they sign in again.
- **Profile button:** the switch-profile button was removed from the header; Log out does the same.
- **Seasonal login picture:** in Seasonal theme & effects a manager can add a login picture for the season (same editor, starting from the current faces so claims carry over). It replaces the login page only while the season is showing and the everyday picture comes back by itself when it ends.
- **Fairy lights:** blinking fairy lights hang along the top of the cases table, the Agent Status panel, the login picture and the welcome page's Christmas card (on top of the string lights on the header). Can be switched off.
- **Naughty-list Santa:** while the Due Reminders tile blinks, about once a minute Santa pops up above the tile, waves, and then a bubble says "Ho ho ho! You are being naughty!" (or a similar line). Can be switched off.
- **No switch-profile button:** the header keeps only Log out, which does the same.
- **3D-style characters:** Santa and the reindeer pulling the sleigh are drawn with soft shading, highlights and shadows (the lead reindeer has a glowing red nose and the reindeer gallop).
- **Naughty List bubble:** Santa's bubble now says they are being naughty and are on his Naughty List (three rotating lines).
- **Light and smooth:** every seasonal animation uses only transform and opacity (no layout or repaint work), the sleigh moves with transform, settings are kept in memory instead of being re-read every second, and nothing seasonal reads or writes the database except when a manager saves. Measured at 60 fps with all effects on and 60 cases, with no long tasks.
- **Santa stays until the tile is clicked:** naughty-list Santa now stays above the blinking Due Reminders tile. When the tile is clicked (or the reminders are done) and the blinking stops, his bubble changes to a Nice List message ("you're back on my Nice List!") and he leaves after a few seconds.
- **Christmas corner:** the tree with the agents' names on the gifts and the countdown to Christmas now sit at the bottom of the Agent Status panel (instead of the dancing Santa, which was removed, and instead of the welcome page).
- **Gift announcement:** in the Christmas season an announcement opens like a present: the gift shakes, the lid pops off with confetti, Santa springs out like a jack-in-the-box, and then the announcement card pops in.
- **Sleigh every 10 minutes:** Santa and his sleigh cross the cases table every 10 minutes (and once about 20 seconds after the dashboard opens).
- **Elves in the case and alert windows:** in the case window one elf sits on the header (the title makes room for him), one scribbles on a notepad in the Case Details header, and one drags gift sacks along the bottom. In alert pop-ups (reminders, mentions, announcements, availability) lights hang along the top of the card, an elf sits on its top edge, one writes beside the card and one drags the sacks underneath, but only where there is empty space, so no field, text or button is covered.
- **More lights:** blinking lights also run along the tiles row, the case window header and section headers (with room made for them), and the welcome page cards.
- **Countdown greeting:** "Merry Christmas from the Partner Engagement Team and Vendor Management Team!"
- **Login picture fills the screen:** on any screen shape (and for any uploaded picture) the space around the picture is filled by stretching and softening its own outer edge, so there are no empty bands and nothing is cropped (every face stays clickable). At Christmas the edges also get leafy vines with poinsettias and holly berries, plus poinsettia bouquets in the corners.
- **New team picture (web and mobile):** adds Jeff Bote (Vendor Management Team - Manager, the man in the middle doing the hand sign) and Arianne Escabillas (Vendor Management Team - Developer, standing on the right), both with full manager access. June John Cruz is now Vendor Management Team - Auditor with the same access. Everyone else keeps their face id, so claimed faces stay claimed.
- **Vendor Management Team and the schedule:** June John Cruz, Jeff Bote and Arianne Escabillas are left out of the Shift Schedule table and its Excel export (they never take cases).
- **"New" clears on the owner's click:** the first time the case owner opens a new case it turns regular at once; the click is also remembered on that screen, so a slow save or an older copy from the database cannot bring the bold "New" back.
- **Cases table height:** on wide screens the cases table is exactly as tall as the Agent Status panel beside it (Christmas corner included, at least 560 px) and scrolls inside.
- **One Arianne profile:** "Arianne May Escabillas" and "Arianne Escabillas" are the same person and are merged into Arianne Escabillas (Vendor Management Team - Developer, full access, fixed face on the right of the picture, not on the shift schedule). Anything saved under the old name follows automatically: the signed-in profile, her password, and her open cases (handed to the agents on shift, or the queue if nobody is on shift). A face she had claimed earlier is freed for someone else.

## Hand-over and balancing rules (applied from the rules checklist, Nov 12)

- **Online agent** = on shift by the schedule, Available, and not within 30 minutes of their own EOS. Managers and the Vendor Management Team never receive cases. Unavailable agents get no new cases and no hand-overs.
- **New cases** go to an online agent (priority first, then fewest cases). Nobody online: the case waits and goes to the first agent who is online. It is no longer given to someone whose shift has not started.
- **End of shift:** the leaving agent's open cases are divided equally between the agents online (round robin). Nobody online: they stay with the leaving agent and go to the first agent who starts or becomes available. A case handed over by hand stays with its new owner until that owner's next EOS.
- **Hand-over by hand** (banner from 60 minutes before EOS, two clicks): divided equally between the agents online. Nobody online: the cases stay with the owner, marked "Hand-over requested", and go out automatically as soon as someone is online. There is no separate queue for hand-overs any more.
- **Balancing at sign-in:** every agent online gets an equal share of the open cases; excess is clawed back from the busiest agents. Cases that were the new agent's before go back first, then untouched cases, then worked ones (newest first). Cases with a reminder due can be moved; cases a person transferred by hand to their owner are not.
- **Productivity:** every agent who handled a case gets one count, on the day it was assigned to them.

## Connection resilience and smoothness (Nov 12)

* **Hardened MongoDB connection:** automatic retry of reads and writes after a dropped connection (`retryWrites`,
  `retryReads`), idle sockets recycled after 60 s before Atlas closes them, bounded timeouts (nothing can hang the page),
  a small always-open connection pool, and a background ping every 25 s that keeps the connection warm and notices an outage
  early. Options written in your connection string still win.
* **Quiet retries on the server:** a call that hits a dropped connection or an Atlas primary switch-over is retried with a
  short back-off (up to 6 s). Real errors (bad data, wrong password) are not retried.
* **No more silent "memory only" mode on a network blip:** if MongoDB is unreachable at start or later, the app stays on
  MongoDB in "reconnecting" mode and recovers by itself as soon as MongoDB answers — no reboot or "Retry connection" needed.
  While it is down, calls fail fast (one reconnect attempt every 2 s) so the page never freezes, and the last known data
  keeps showing.
* **Saves are never dropped:** in the browser, a save that could not be completed is kept and sent again automatically
  (back-off up to 8 s, for up to 15 minutes). It is also kept in the browser's storage, so even if the page is reloaded or
  closed during an outage, the next page sends it (only changes less than 10 minutes old, so newer data is never
  overwritten). A small amber badge "Reconnecting to the database — your changes are kept and will save automatically"
  appears only while this is happening; the "Could not save" pop-up no longer shows for a temporary disconnection.
* **Smoothness check (60 cases, all Christmas effects on):** 60 fps steady, no long tasks; a full dashboard redraw takes
  about 1.3 ms and the once-a-second seasonal/upkeep work about 0.3 ms.
* `.streamlit/config.toml` turns off Streamlit's file watcher and usage stats (less background work on the server).
* Tests: `tests/test_reconnect.py` (server retries, outage, automatic recovery) and `tests/shim_reconnect.js` (browser keeps
  and resends saves, replay after a reload).


## Round robin for new cases and handover/new counts (Nov 13)

* **New cases are assigned round robin.** Each new case (Add Case, bulk upload, or a case that waited in the Queue) goes to
  the agent on shift and available whose last new case is the oldest; an agent who has not had one yet goes first. So
  everyone on shift takes a turn before anyone gets a second new case, no matter how many cases they already hold. Ties go
  to the ★ priority agent, then the order of the shift schedule. Off-shift, unavailable, near-EOS agents and the Vendor
  Management Team are skipped. Hand-overs and balancing do not change whose turn it is (stored per case as `rr`).
* **Agent Status → Cases today** now shows two counts: **↪ handover** (cases handed to the agent today by end of shift,
  manual hand-over or balancing) and then **new** (new cases received today). On a phone the two counts stack.

## Vendor Management titles and New Year season (Nov 13)

* The name/role chip between the gear and Log out now shows the Vendor Management title: **Auditor · June John Cruz**,
  **Developer · Arianne Escabillas** (the same person as Arianne May Escabillas), **Manager · Jeff Bote**. Hover shows the
  full title. The welcome page and the Profiles list use the same titles.
* June John Cruz (Auditor) has the same access as a manager. Arianne (Developer) has every manager permission, plus
  developer-only protection: only she can clear her password, release her face or delete her profile.
* A Vendor Management member still signed in from an older agent sign-in is upgraded to manager access automatically.
* **Countdown:** from Christmas Day the countdown below Agent Status counts down to New Year.
* **New Year (Dec 31 – Jan 7, follows Christmas automatically; "Then New Year" option in Seasonal theme & effects):**
  fireworks (a short show every 3 minutes, a bigger one at midnight), a flashing "Happy New Year 2027!" banner above the
  tiles (New Year's Eve: "2027 is almost here!"), a big "Happy New Year" flash with fireworks once a day when the dashboard
  opens, gold confetti, a gold header garland, and a navy/gold corner with a clock, champagne, balloons with the agents'
  names and the countdown (then "Happy New Year 2027!"). Christmas-only decorations (Santa, elves, sleigh, fairy lights)
  end when New Year starts. Managers can also pick New Year as its own season with its own options. Fireworks pause in a
  hidden tab and while a case or Settings is open; nothing blocks clicks. Measured: 60 fps during fireworks.

## Catch-up balancing (Nov 13)

* An agent who has not received any hand-over since signing in — because they were Unavailable, their shift had not started
  yet, they were close to end of shift, or the data was still loading — now gets their equal share of open cases from the
  other agents online as soon as they can take cases (Available, on shift). The same rules as sign-in balancing apply
  (their own former cases first, manual hand-overs stay put).
* It is checked every 30 seconds in the agent's own browser and happens once per sign-in: it stops as soon as the agent has
  received a hand-over, or if they already hold an equal share (nobody is given cases just because).
* Fix (Nov 13): agents tagged as **coordinator** were skipped by sign-in and catch-up balancing. They now get hand-over
  cases like every other agent. The shared "Coordinator" sign-in, managers and the Vendor Management Team are still never
  given cases.

## No shared Coordinator sign-in (Nov 13)

* The leftover shared "Coordinator" identity is removed. A coordinator is an agent tagged as coordinator in Profiles: they
  sign in with their own face/name, act and are logged under their own name (no more "Coordinator" in case history,
  announcements or acknowledgements), see "My Cases" as their own, and keep the coordinator extras (see all cases,
  monitoring alerts, settings a coordinator may use).
* Coordinators receive cases like every agent: new cases by round robin and hand-overs (end of shift, manual hand-over,
  sign-in and catch-up balancing).
* Announcements no longer list a separate "Coordinator" recipient.

## Coordinator access (Nov 13)

* An agent tagged as coordinator has manager access except three things that stay manager-only: changing other people's
  role (the Coordinator tick), the seasonal theme, and the login page / login profile faces (DIY).
* Release face, Clear password and Delete member account in Profiles are for managers and the Vendor Management Team only
  (changed Nov 13). Coordinators keep everything else they had (all cases, Reports, Required checklist, schedule, timezone,
  uploads, alerts, monitoring) and still receive new and hand-over cases.

## Hand-over round limits (Nov 13)

* Every hand-over (EOS, hand-over by hand, cases waiting for an available agent, balancing) is dealt **one case at a time**
  to the agent online with the fewest hand-over cases this shift, up to the **round limit**: 15 per agent in round 1; when
  every agent online has 15, the limit becomes 25, then 35, and so on, until every case is assigned.
* What counts toward the limit: hand-over cases received since the start of the agent's shift that are still theirs, open
  or closed. Closing cases quickly does not bring more cases; a case moved away by balancing stops counting for the giver.
* **New cases are not counted**: they are dealt round robin on top of the hand-over limit, and never moved by balancing.
* An agent who was Unavailable, signed in late or whose shift starts later is filled up to the round in progress as soon as
  they can take cases (checked every 30 s, again each time they come back from Unavailable), from the agents with the most
  hand-over cases, never leaving a giver below the receiver. Own former cases go back first, then untouched ones; cases
  handed over by hand to someone stay with them.
* Agent Status shows the round in progress, e.g. "Hand-over round 2 · up to 25 each".
* Fix found by simulation (Nov 13): catch-up stopped when the agent with the most hand-over cases had already closed all of
  them. That agent is now skipped and cases come from the next agent who has open ones.

## Hand-over and balancing rule conflict check (Nov 13)

Audit of every place that assigns cases, plus `tests/rules_conflict_check.js`: random shifts, statuses, EOS, new cases,
closures and catch-ups run through the real app code, and every assignment is checked against the rules (never managers;
nothing left off shift or in the Queue while someone is online; only online agents receive; fewest hand-overs first / round
robin for new cases; a giver never ends below the receiver; running again moves nothing; new cases never moved by balancing;
round limit respected). 0 violations; the checker was verified by deliberately breaking the rules (it caught every break).

Conflicts found and fixed:
* Other assignment paths (a person removed from the schedule, an owner missing from an uploaded schedule, the "at EOS it will
  go to…" preview) still picked the agent with the fewest cases in total, set the owner silently and did not count it as a
  hand-over. They now follow the hand-over rule (fewest hand-over cases this shift), are logged, and count toward the limit.
* Agent Status "handover" showed cases received today (calendar day, including ones moved away) while the round limit used
  this shift's count. It now shows the same count the round limit uses.
* Every open screen ran the automatic EOS hand-over each second, so two screens could hand the same case to two agents in
  the same second. Now one screen at a time does it (20-second lease in the database; another screen takes over if it closes).
* The EOS banner still said cases are "divided equally"; it now describes the round limits. Unused old equal-split code removed.

Known by design (not conflicts): a coordinator's manual transfer can go above the round limit and is never moved by
balancing; cases of an agent who is Unavailable stay with them; cases are counted one each, whatever the severity.

## Hand-over formula, worked-only productivity and checklist attribution (Nov 13, evening)

* **Hand-over formula (replaces the 15/+10 round limits):** total hand-over cases ÷ available agents.
  * A batch (end of shift, hand-over by hand, cases waiting for an available agent) is split equally between the agents
    online: 100 cases ÷ 4 agents = 25 each. All agents leaving at the same time form one batch.
  * Each time another agent becomes available (signs in on shift, starts their shift, comes back from Unavailable), the open
    hand-over cases are divided by one more agent: 100 ÷ 5 = 20, so the new agent gets 5 from each. A giver never drops below
    the receiver; givers with no open hand-over case are skipped.
  * New cases (round robin) are not part of the total; they come on top.
  * The formula works in the background only: Case History shows a plain line ("… reached end of shift (EOS): case handed over
    to …", "… became available: hand-over case moved from …") and Agent Status shows only each agent's counts — hand-over
    cases counted as their productivity, then new cases received.
* **Productivity / Agent Status "handover":** a hand-over case counts only for an agent who updated it — added information
  (any case detail), added, completed or acknowledged a checklist item, set a reminder, added a work order, tagged a revisit
  or closed it. A new case still counts for the agent who received it.
* Every piece of information added in the case window is written to Case History (checked for every field and button).
* **Checklist items** show who added them and who completed / acknowledged them, with the time ("Added by Kenjie · 7:41 PM ·
  Completed by Karen · 7:41 PM"); older items take this from the case history; template items show "Added by System".

## Checklist applied (Nov 13, 8:45 PM)

* Dropped "balancing runs once per sign-in": the catch-up check now repeats every 30 seconds until the agent actually holds
  their share (a first check that found nothing movable no longer ends it). Once they hold it (or are within one case, or
  nobody has 2+ more), it rests until they next become available, so closing cases later does not pull in more.
* Dropped "agents involved in a move get a pop-up": automatic hand-overs and balancing moves no longer show a pop-up; the
  line in Case History stays. A manager or coordinator who transfers a case by hand still sees their own confirmation.
* All other 38 rules kept as they are.

## Naughty-list Santa stays until every due reminder is cleared (Nov 13)

* Santa pops up on the Due Reminders tile as soon as a case reaches its due time and stays there until **all** due reminders
  are cleared — clicking the tile (which stops the blinking) no longer sends him away.
* Each time a case reaches due he names its owner(s): "Ho ho ho! 🎅 Karen Sabile, you have been listed on my Naughty List 📜 —
  a case reached its due time!" (several owners are named together: "A, B and C").
* When an owner's due reminders are cleared: "✨ Kenjie Locsin is off the Naughty List — due reminders cleared! 🎁" (green).
  Between announcements his bubble shows the current list: "📜 Naughty List: … — clear the due reminders to get back on the
  Nice List!"
* When nobody is left: "… everyone is on the Nice List! 🎁" and he leaves.
* Light: the list of owners is collected in the dashboard's existing once-a-second pass (no extra scan) and the bubble is
  redrawn only when the list changes. Measured with 60 cases, Santa, sleigh, fairy lights, snow and the Christmas corner:
  58–60 fps, no long tasks.
* Update (Nov 13, 9 PM): each owner is listed once with the number of due cases beside the name ("Kenjie Locsin 10x"); another
  due case for the same owner only raises the count ("Kenjie Locsin 11x — another due case added to your count…"). An owner
  who was cleared off the list earlier today and comes back: "😄 Looks like we have someone who enjoys the Naughty List —
  Kenjie Locsin 1x is back on it!"
* The bubble never covers anything important: Santa stands on the part of the Due tile's top edge with no text, and the
  bubble tries beside him (right / left), level with his feet and above his head, keeping the spot that touches no text,
  button or tile number. If every spot would cover something, the message is shown in a strip right under the tiles (it takes
  its own space). On phones Santa and his message always sit in that strip.
* Placement is worked out only when the text or the tile position changes. Measured: 58–60 fps with all effects, no long tasks.

## Idle sign-out rules and the Agent productivity & due misses report (Nov 14)

* The 8-hour inactivity sign-out no longer applies to managers and the Vendor Management Team.
* An agent signed out for inactivity comes back as **Available** when they sign in again.
* **Settings → Reports → 🏅 Agent productivity & due misses** (same date range / account / case type filters, CSV download):
  * Per agent: new cases received, new cases updated, hand-over cases received, hand-over cases updated, update rate,
    productivity (new received + hand-over updated, the same count as Agent Status), cases closed, due misses, average and
    longest time to acknowledge, and reminders still unacknowledged.
  * Due misses list: every reminder that reached its due time before anyone acknowledged it, counted for the person who
    owned the case at that moment. If it was still unacknowledged when the case moved to the next agent it stays counted for
    the first owner (the note says who it was handed to). Shows who acknowledged it, when, and the time until acknowledged.
  * Back-tracking: cases now keep an exact ownership history (`ownh`); older cases are rebuilt from Case History
    ("Ownership transferred" and "Reminder ETA reached" lines), as far back as their history goes.
* Clarified (Nov 14): "Available on sign-in" applies only to an agent signed out because they were inactive for more than
  8 hours (including coming back to a screen left idle over 8 hours). An agent who is signed in and on a break or lunch keeps
  their status, and signing out and in by hand never changes it.
* **Performance monitor** (top of the Agent productivity & due misses view, also in the CSV): agents grouped by shift, with
  follow-through (update rate, aim 80%+), due misses per case handled (aim ≤ 0.1), average time to acknowledge (aim ≤ 30 min),
  output vs the shift's median productivity, the update rate for each of the last 4 weeks with a trend arrow, and a status
  with the reason: **Strong** (80%+, ≤ 0.1 misses per case, ≤ 30 min, nothing open), **Needs coaching** (under 50%, 0.3+
  misses per case, 2+ still open, or over 2 h to acknowledge), **On track** in between, **Not enough data** under 5 cases.
  "Last 14 days (recommended)" button; Needs coaching is listed first in each shift.

## Nov 14 (afternoon): closed cases, name merge, regional performance dashboard, realtime and speed

* **Closed cases** never take part in hand-over or balancing (blocked at the single place every move goes through). When an
  agent closes a case it is tagged to them (owner = the agent who closed it, `closedBy` kept). Closed cases that had been
  moved after closing are returned once, automatically, to the agent who closed them (or, if a manager closed it, to the
  owner at that moment) — logged in Case History.
* **Bonnylet Manalo = Bonylett Manalo** (the schedule's spelling is kept). Names are merged everywhere they are read: case
  owners, hand-over credits, ownership history, checklist and Case History, so the reports count one person.
* **Performance dashboard** (Reports → Agent productivity & due misses): grouped by **region — APJ, EMEA, AMS** — taken from
  the start time each agent works most on the shift schedule (Manila time: 05:00–11:59 APJ, 12:00–19:59 EMEA, 20:00–04:59
  AMS). The region is remembered with a date whenever the schedule is saved, so a schedule change never moves earlier
  records. Each region shows summary cards (cases handled, team follow-through, due misses, average time to acknowledge),
  a 4-week follow-through trend chart, and per agent bars for follow-through (80% target line), due misses per case and
  productivity. Only agents who are clearly not performing are highlighted in red ("Needs attention": under 40% updated,
  3+ due misses at 0.3+ per case, 3+ reminders left unacknowledged, or over 4 h on average to acknowledge; at least 8 cases).
  Full numbers and the due-miss list are folded underneath; the CSV includes the region.
* **Realtime**: the server now remembers which documents each change touched and sends a browser only the changed
  documents since its copy (one case instead of the whole collection); the browser applies them in place. Coming back to
  the tab asks for the latest immediately. Another person's change shows within about a second, without a refresh.
* **Speed / no visible refresh**: the browser↔server heartbeat runs inside a Streamlit fragment, so only that small part
  re-runs (requires Streamlit 1.37+, now in requirements.txt; older versions fall back to the full re-run). On screen, a
  dashboard section is rebuilt only when its content changed, and an open case only when that case changed — no flicker,
  open drop-downs stay open, animations don't restart. Measured with 120 cases: 60 fps, no long tasks, 1.3 ms per redraw.

## Case History fix (Nov 14, evening)

* Cause: the history of every case was taken from one shared activity list, of which only the newest 1,000 entries are
  loaded. As the team logged more actions, older entries of a case fell out of that window and disappeared from its Case
  History. Also, on a shared screen a new entry appeared only after the server echoed it back.
* Fix: every entry is now also stored inside the case itself (newest 400 per case), and Case History shows both sources
  merged without duplicates — a case keeps its full history however busy the team gets. New entries appear instantly.
* Two owner changes were not written to the history at all; now they are: renaming a person on the shift schedule (their
  cases follow the new name) and merging a duplicate name (e.g. Bonnylet → Bonylett Manalo).
* Entries from earlier days show the date as well as the time.
* Note: entries that had already dropped out of the 1,000-entry window before this fix cannot be shown again unless they
  are still in the database's activity list; everything from now on is kept.

## Every action in the case history, and faster opening (Nov 14, night)

* **Case History** is complete again for every case: the complete history of a case is loaded from the database when the
  case is opened (one quick filtered read, indexed), so entries older than the dashboard's newest-1,000 window show too —
  including who added, completed, acknowledged or edited each checklist item (old items get the names from their history).
  Reports load all history entries of the chosen period, so productivity and due misses count older cases correctly.
* History is stored once (the activity list, kept forever) — the copy-inside-the-case approach from earlier today is
  stopped so case documents don't grow and slow the app down (entries already stored that way are still shown).
* Checklist items now also show **Edited by** (name and time) when their text was changed.
* **Faster opening (browser and phone)**, measured on a phone with a slowed-down processor: about 2 s → 0.9 s until the
  styled page shows, before even counting the downloads removed:
  * Tailwind styles are pre-built into the page instead of being compiled in the browser at every start
    (visually identical, checked screen by screen; `tools/tailwind_tokens.py` + `tools/tailwind_build.js` rebuild them).
  * The two Excel libraries (~2 MB) no longer block the page: they load quietly a few seconds after start, or at once when
    an upload / download needs them.
  * The two login pictures (~0.75 MB of text inside the page) are served as separate image files, downloaded in parallel and
    cached by the browser; the page is less than half the size.
  * The first load sends only the newest 1,000 history entries and cases (what the page shows) instead of the oldest 3,000
    history entries, which the page then had to replace.

## Balancing fix: cases move as soon as an agent becomes available (Nov 15)

Why cases were not moving to a newly available agent (rules that got in each other's way):

* **Balancing ran only in the joining agent's own browser** (checklist rule "the check runs in the agent's own browser").
  If her tab was closed, in the background or on a sleeping phone, nothing moved. Now the one screen that already runs the
  automatic EOS hand-over also does balancing, every 5 seconds, for any agent who became available, whether or not her own
  browser is open. Her own browser stays as a backup only when no other screen is running it (two screens moving cases at
  the same time could give her twice her share).
* **"Done" was remembered per sign-in**, so an agent who stayed signed in from one shift to the next was never balanced at
  her next shift start. It is now remembered per availability: shift start, sign-in on shift, or back to Available. Each
  one starts a fresh check; after she holds her share the check rests until the next one (unchanged rule). Done marks are
  stored in `config/baldone`, so a screen taking over does not repeat them. Sign-ins are signalled with a small document per
  agent (`avail/<name>`), not by rewriting the staff list.
* **Agents ending their shift soon were not asked to give first**: cases were always taken from whoever held the most
  hand-over cases. Now an agent whose shift ends within the next 4 hours gives first (soonest EOS first, only down to the
  share, never below the receiver), then the busiest. Those cases would be handed over at their EOS anyway.
* Back to Available now balances straight away (it used to wait for the next 30-second check).

Unchanged on purpose (your checklist): new cases are not counted in the share and never moved by balancing, and cases a
person transferred by hand stay put. So an agent with 2–4 hours left whose load is mostly **new** cases keeps those until
her EOS, when all her open cases are handed over.

Checked: new feature checks (shift start with no browser open, near-EOS agent gives first, new cases stay, rests after
share, back from Unavailable, sign-in, next shift, own browser stays out while another screen balances) and the rule
conflict fuzz now also runs the hand-over screen's balancing (60 scenarios, 0 violations, a second run moves nothing,
also with the agents' own browsers switched off).

## Productivity & due misses report update (Nov 17)

* **Every update counts for productivity.** Any case an agent updates counts: a value in a field, a checklist item, a
  maintenance window (set, updated, added, edited, end set), a reminder, closing it, and so on. Each update also marks the
  case with the agent and the day (`wk` on the case, one time per day per agent), so the count no longer depends on the
  case history being loaded. A case updated on a later day counts on that day too.
  **Productivity = new cases received + cases updated, one per case per agent per day.** Several fields or updates on
  one case on the same day count as 1. If the agent updates the same case again on another day (for example after
  receiving it again), that counts 1 for that day. The day a new case was received is already counted under New cases
  received, so updating it that day adds nothing. A hand-over case counts on the day the agent updates it. A period
  total is the sum of its days. The full numbers table has the column **Cases updated (1 per case per day)**. Agent
  Status's first number is the cases (other than that day's new ones) the agent updated that day.
* **Numbers instead of bars.** The per-region table shows Productivity, Follow-through, Due misses, Due misses per case
  and Avg time to acknowledge as centred numbers. The full numbers and due misses tables are centred too (long text
  columns stay left-aligned).
* **Graphs.** "Productivity and due misses per day" for the period (last 31 days at most), and "Productivity and due
  misses per agent" in each region. The numbers are written on every bar.
* **Excel instead of CSV.** "⬇ Download Excel" builds a formatted workbook. It has a Dashboard sheet (Needs attention rows
  in red, with the per-day chart and one chart per region), Productivity (full numbers, total row, chart), Per day (with
  chart) and Due misses.
* **Daily trend:** "Net" is now **Variance** (created − closed), on screen and in the Excel file.

One-time changes to data, like merging a person, profile or account, are done straight in the database with a separate
script that is run once. They are not added to the app.

## Productivity report: one row per agent, breakdown, guide, agent view (Nov 17, later)

* **One row per agent, in the current region.** Counts that were split by a schedule change or a time-zone difference
  are combined, and the agent is shown in their current region (today's schedule, else the last region remembered).
  This replaces the Nov 14 rule that kept older records in the earlier region. The one-time region script for
  Jovi Martinez is no longer needed.
* **Productivity breakdown** (each count is 1 per case per day):
  * New cases received: each new case counts 1 on the day it was received.
  * Hand-over cases updated: hand-over cases the agent updated, 1 for each day they updated it.
  * Own cases followed up: the agent's own new cases updated again on a later day.
  * Other cases updated: a colleague's case the agent updated.

  Productivity is the sum of these four. The full numbers table is grouped into
  ① Received → ② Updated (follow-through) → ③ Productivity → ④ Due reminders, with a Total row. The dashboard table has
  a Breakdown column ("6 new + 4 hand-over + 1 follow-up + 0 other").
* **Guide:** "ⓘ Guide: what each column means" sits above the full numbers table and is the first sheet (Guide) of the
  Excel file. The Excel file also has the breakdown columns.
* **Agents see it in their profile:** Settings → **🏅 My productivity**. It is the same report, showing only their own
  numbers, with their region's average per agent to compare. It has the same charts, due misses list, guide and Excel
  download. Managers and coordinators keep the full Reports tab.

## Scorecard and the New tag (Nov 17, later)

* **Scorecard** (Reports → 🎯 Scorecard; agents see their own card at the top of Settings → 🏅 My productivity). Each
  agent's score out of 100:

  | Measure | Points | Full points when |
  |---|---|---|
  | Follow-through (cases updated ÷ received) | 30 | 80% or more |
  | Due misses per case | 25 | 0.15 or less (no points at 0.5) |
  | Average time to acknowledge | 10 | under 1 hour (no points at 8 hours) |
  | Productivity per active day, compared with the region average | 25 | 90% of the average or more |
  | Due reminders still unacknowledged | 10 | none (1 left = 5 points, 2 or more = 0) |

  Status: On track 85+, Watch 70–84, Below target under 70. Agents with fewer than 8 cases in the period are not scored.
  Each card shows the last 4 weeks of scores and the productivity breakdown. Managers and coordinators can add a context
  note for the month (stored in `config/scnotes`), and the agent sees it on their card. Opening the Scorecard selects the
  last 28 days. The Excel download has a Scorecard sheet.
* **New tag:** only a case added with **+ Add** (or the bulk case upload) shows as New, for the agent it was added for.
  A case that is handed over at end of shift, balanced or transferred loses the tag. Older moved cases that are still
  flagged in the database are not shown as New either.

## Bulk cases, developer access, automatic EOS aux (Nov 17, later)

* **Bulk upload = old cases, never new.** Only a case added with **+ Add** is a new case. Cases loaded with the bulk upload
  have the original owner "Bulk upload" (`BULK`). They are given to agents like hand-over cases (not by the round robin),
  are never tagged New, and are not counted as "new received". An agent gets productivity for a bulk case when they
  update it, the same as a hand-over case.
* **Developer access:** on the password prompt of any profile, the Developer's own profile password also opens it (for
  maintenance), with the note "Opened with developer access". The Developer needs a password set on her own profile.
  Everyone else still needs that profile's password.
* **Automatic aux EOS:** when an agent's shift ends, the screen that runs the hand-over sets them to Unavailable · EOS.
  When their next shift starts it is set back to Available (only if it is still the automatic EOS), so they get cases
  again as before. An agent who switches back to Available after EOS (overtime) is not set to EOS again for that shift.
  EOS is not in the list of reasons an agent picks by hand.

## Productivity = updated cases only; 1–5 scorecard; name merges from the database (Nov 17, later)

* **Productivity = old cases updated (hand-over / balanced / bulk) + new cases updated**, one per case per day. A case that
  was assigned but not updated does not count. A note says so on the dashboard, above the full numbers table, in the
  guide and in the Excel file.
* The breakdown has been removed. Each agent now shows **Old cases: received · updated** and **New cases: received ·
  updated**. The full table has the columns Old cases (Received, Updated), New cases (Received, Updated),
  Productivity (old updated + new updated), Update rate, and the due reminder columns.
* **Unassigned** rows (no region, or the name "Unassigned") are not shown.
* **Scorecard, rated 1 to 5.** Each KPI is rated with the score table below. The overall score is the weighted average of
  the ratings, from 1.00 to 5.00. Exceeds 4.50+, On track 3.50–4.49, Watch 2.50–3.49, Below target under 2.50.

  | KPI | Weight | 5 (highest) | 4 | 3 | 2 | 1 (lowest) |
  |---|---|---|---|---|---|---|
  | Follow-through | 30% | 90%+ | 80–89% | 70–79% | 50–69% | under 50% |
  | Due misses per case | 25% | ≤0.05 | 0.06–0.15 | 0.16–0.25 | 0.26–0.40 | over 0.40 |
  | Time to acknowledge | 10% | ≤30 min | 31–60 min | 1–2 h | 2–4 h | over 4 h |
  | Productivity per active day vs region average | 25% | 100%+ | 85–99% | 70–84% | 55–69% | under 55% |
  | Reminders left unacknowledged | 10% | 0 | 1 | 2 | 3–4 | 5+ |

  A KPI with no value for the agent (for example no due reminders, so no time to acknowledge and nothing open) is left
  out, and its weight is shared equally by the other KPIs. An agent with no data in the period shows "No data" with no
  score. With fewer than 8 cases, the ratings are shown but there is no overall score. The Excel file has the Scorecard
  and Score table sheets.
* **Same person, two names** (Settings → Profiles, managers and Vendor Management only): choose the name typed another
  way and the name on the schedule to keep, then click **Merge**. Productivity, scorecard, due misses, case history and
  region are then counted under the kept name. Merges are saved in `config/aliases`, so no code change or script is
  needed. ✕ undoes a merge (after a refresh).

## Monthly shift schedule, attendance and Absent (Nov 17, later)

* **Monthly schedule.** Settings → Shift Schedule shows a whole month (‹ month ›). Each person has one value per day: a
  shift time, OFF, PTO or **Absent**. Values are saved by date (`msch` on each person in the staff list; about 13 months
  are kept). A day without a monthly value falls back to the weekly pattern (shown faded).
  * **Template** downloads the monthly layout for the month shown: names in column A, the dates across row 3
    (YYYY-MM-DD) and weekdays in row 4. `templates/IM_Shift_Schedule_Template.xlsx` and the built-in copy use the same
    layout.
  * **Upload** reads that layout, keeps earlier months, and sets the weekly fallback from the month. The old 7-day
    layout still uploads as the weekly pattern.
  * **Export current** writes the month shown in the same layout.
* **Region backtracking:** the region an agent had in a month comes from that month's schedule. The productivity report
  and scorecard use the region the agent worked in during the selected period (still one row per agent).
* **Log-in time and attendance:** the first time an agent is signed in to PAT for a shift (from 2 h before its start) is
  saved in `att/<name>_<date>`. Agents who stay signed in are recorded when the shift window starts.
  * **Absent:** an agent on shift with no log-in yet shows as Absent (Agent Status and Shift Schedule) and gets **no
    cases** (round robin, hand-over, balancing) until they log in.
  * Logging in clears Absent at once; it counts as **Late** if the log-in is more than 5 minutes after the start.
  * No log-in before EOS: the screen that runs the hand-over marks the day Absent automatically.
  * Attendance is counted from the day this version first runs (`config/att.since`).
* **Reports:** the productivity report shows attendance per agent, in the full table (scheduled shifts, present, late,
  absent, attendance %) and as a list (🕘 Attendance). The Excel file has an Attendance sheet.
* **Scorecard:** Attendance is a KPI (15%). 100% = 5, 95–99% = 4, 90–94% = 3, 80–89% = 2, under 80% = 1. The weights
  are now Follow-through 25%, Due misses 20%, Time to acknowledge 10%, Productivity 20%, Unacknowledged reminders 10%,
  Attendance 15%. A KPI with no value still shares its weight with the others.

## Region by date, first-month attendance, speed (Nov 17, later)

* **Region by date:** each case counts in the region the agent was in on the day they received it (received counts) or
  updated it (productivity). The region comes from that day's shift on the monthly schedule (`regionOn`). Due misses
  use the due date, and attendance uses the shift date. An agent whose region changed in the period appears in each
  region with the counts for those days. Without a change, the agent has one row as before.
* **First month of attendance** (the month tracking started in, from `config/att.since`): every scheduled shift counts
  as present (100%), except days marked **Absent** on the schedule. Automatic Absent marks are not counted or shown for
  that month. From the next month on, attendance comes from the log-in times. The live rule "not logged in by shift
  start = no cases" still applies.
* **Speed:**
  * The productivity and scorecard numbers are worked out once per data version and reused across views, dates and the
    trend (`PD_CACHE`).
  * Every case is read once into an index (credits, update days, closes, due reminders), and each period only filters it.
  * The per-day chart comes from the same pass instead of one recount per day.
  * Name and person lookups are memoised.
  * Agent Status day counts are computed once per redraw.

  Measured with 1,500 cases and 60,000 history entries: opening the productivity view went from 0.59 s to 0.10 s
  (0.05 s when reopened), the scorecard from 0.21 s to 0.01 s, and a full screen redraw from 36 ms to 16 ms.

## One row per agent, earlier region compared separately (Nov 17, later)

* A schedule or region change no longer splits an agent. Each agent is **one row in their current region** (monthly
  schedule), in the dashboard, full numbers, scorecard and Excel file.
* The days an agent worked in an earlier region during the period are kept apart (`segs`). In the scorecard,
  productivity per active day is compared with a benchmark that mixes the region averages, weighted by the agent's days
  in each region. Earlier days are compared with the earlier region, and current days with the current region.
* The tables and scorecard cards show this as "· earlier EMEA 3 days". The productivity result on the card says which
  regions the average mixes.

## Follow-through, store number, quiet alerts, coordinator on duty, steadier screen (Nov 17, evening)

* **Follow-through = total productivity ÷ total cases received**, in Agent productivity & due misses (dashboard, trend,
  full table, Excel) and in the scorecard. It can go over 100% when cases are updated on several days.
* **Store number:** a required field beside Account name in the case details (needed to close the case, logged in
  Case History). In the Weekly report, the Account Name column shows the store number, or the account name when no
  store number is set yet.
* **Quiet alerts** (Settings → Profiles, managers and Vendor Management): the people on this list get no reminder alarms
  and no alert or mention pop-ups; announcements still pop up. It starts with Joerolyn Franquelli and Jose Teves and is
  saved in `config/quiet`.
* **Coordinator on duty** (Agent Status, managers and coordinators choose; saved in `config/cod` with the history):
  * The coordinator on duty gets every pop-up and alert, shows the aux "Coordinator on duty", and gets no cases.
  * Coordinators not on duty get alerts for their own cases and mentions only. With nobody on duty, coordinators get
    everything, as before.
  * Time on duty is left out of productivity: updates made and cases received while on duty do not count.
* **Steadier screen:**
  * A case saved with a missing or odd field (no owner, items not a list, a null item, ...) could stop the whole screen
    from drawing. Every case is now tidied when it is read, and if a redraw ever fails it tidies the data and draws again.
  * The Streamlit frame height is now kept up to date (it was set once), so the app keeps filling the window.

## Blank Account Name without a store number; no lost typing on a white flash (Nov 17, night)

* **Weekly report:** the Account Name column shows the store number and stays blank when the case has none.
* **White screen:** Streamlit rebuilds the app's frame (a white flash that loses unsaved typing) when something appears
  above it or the server run fails. To stop that from happening:
  * The connection spinner and the database error no longer appear above the app; the error sits in a fixed slot.
  * The server always draws the app's frame, even if handling a request fails.
* **If the frame reloads anyway** (for example a network drop or a server restart), the case that was open and what was
  being typed (case details, Add Case) are kept in the browser (`pat_draft`, up to 2 hours). They are put back after the
  reload, with the note "Restored what you were typing", and fields that save on change are saved.

## Monthly filter by default; productivity top rating at 100% (Nov 17, night)

* **Monthly filter:** Agent productivity & due misses, the Scorecard and My productivity open on **this month** (the
  1st to today). The filter bar has a **Month** picker and **This month** / **Last month** buttons. An earlier month
  covers the whole month. Dates can still be set by hand.
* **Scorecard, productivity per active day vs the region average:** 100% or more = 5 (highest), 85–99% = 4,
  70–84% = 3, 55–69% = 2, under 55% = 1.

## Fix: the schedule reverting and the app refreshing (Nov 17, late)

What went wrong:
* **Status saves rewrote the whole staff list.** A status change (the automatic EOS aux, Available / aux, idle
  sign-in, coordinator on duty) wrote the whole staff list, including the shift schedule, from that screen's copy.
* **Computer clocks decided which copy won.** A screen ignored a newer schedule if its own last save had a later time on
  its computer's clock, so a screen with a clock a few minutes ahead kept the old schedule and kept writing it back.
  The screen that runs the hand-over was also chosen by computer clocks, so two screens could both run it and write in
  turn: the constant refreshing.
* **Reloads replayed old saves.** After a reload, settings saves left over from the previous page (up to 10 minutes
  old) were sent again.

Fixes:
* **Status saves:** `saveStatus` writes only the status fields onto the newest saved staff list (`STAFF_DOC`), so a
  status change can never put back an older schedule. Only schedule edits by a manager or coordinator write the schedule.
* **Accepting newer copies:** a newer staff list from another screen is always taken (no clock comparison). The
  automatic region-history save runs at most every 10 minutes per screen.
* **Server clock:** every screen uses the server's clock (`srvNow`, sent with every reply) for the hand-over lease and
  for save times.
* **No replays of settings:** settings saves (`config`, seats, sign-in marks) are never replayed after a reload. Other
  saves are replayed for 2 minutes only.
* **Frame height:** it is no longer recalculated on a timer (scrolling could change it and move the page). It is
  worked out at start and on resize, and the same height is re-sent every 30 s.

The schedule that was overwritten must be uploaded again once, after this update is live.

## Fix + new: zeros after a reload, database notices, COD aux, transfer several cases (Nov 18)

- **No more counters dropping to 0.** The page keeps the last data it saw in the browser. When it reloads (Streamlit
  reconnecting, a refresh), that copy is shown straight away and replaced by the server's copy as soon as it arrives.
  While only the kept copy is shown, no screen moves cases on its own and staff/status saves wait for the server's
  copy, so an older schedule is never written back. Counters show "…" while the first data is still loading.
- **Fewer "disconnected" notices.** A MongoDB hiccup shorter than 8 seconds (`DOWN_GRACE`) is retried quietly and not
  reported. The "Reconnecting" badge appears only when the problem lasts more than about 6 seconds. The connection pool
  is larger (50, wait up to 20 s). Large collections are no longer sent along with every answer (over 1.5 MB per
  collection, or 3 MB in total); the browser fetches them the normal way, so slow connections stop dropping.
- **The coordinator on duty is set to Unavailable · COD automatically.** That stops every screen from giving them
  cases, including screens still running older code. They can't switch themselves back to Available. When the duty
  ends (or moves to someone else) they go back to Available.
- **⇄ Transfer cases** (next to Add Case): tick several open cases (search and "Select all shown" help), pick a person
  or "Next available agent", then Transfer. Managers and coordinators see all open cases; agents see only their own.
  Closed cases never move. Each move is logged as "Transferred by … (several cases)".
- Tests: `tests/shim_boot_cache.js` (new), Nov 18 block in `tests/feature_checks.js`, grace period and push cap in
  `tests/test_reconnect.py`.

## Fix: background refreshes never disturb typing; everything typed is saved (Nov 18, later)

- **Refreshes stay in the background.** The dashboard redraws every second, and the open case and Settings redraw when
  another screen saves. Those redraws now keep whatever is being typed: the text, the cursor position and the focus stay
  as they were (`withKeep` around `render`, `renderCase` and `setTabTo`). A field is only reset after the person submits
  it (Enter, or a button).
- **Conflicts found and fixed.** The 1-second timer, the case-change listener and the Settings listeners each redrew
  the screen on their own rules, and some of them threw away fields that were being typed in. All of them now go
  through the same keep-what-is-typed step.
- Test: `tests/typing_keep.js` (real browser).

## Case details save exactly as before (Nov 18, latest)

- The original saving behaviour of the case details is back, unchanged:
  - a case field saves when you leave it;
  - checklist items, work/part orders, the maintenance window and the revisit save with their buttons (Add, Set, Save…).
- Removed: the 2-second autosave while typing, saving on tab leave, and the save-on-close of unfinished entries
  (Nov 18), including their `dft` case field.
- Kept: background redraws don't wipe what is being typed, and the draft keeper (Nov 17) still puts back typing after a
  page reload.
- Fixed: an open case no longer keeps showing an old value after a save from another screen, or after the page's
  kept copy is replaced by the server's. Only fields being typed in are kept over a redraw.
- The browser's kept copy is refreshed every 4 seconds (was 15) after a change, so it is closer to the latest saves.
- Test: `tests/typing_keep.js` updated; `tests/autosave_close.js` removed.

## Nothing typed in a case is lost; saving happens in the background (Nov 18, 01:20)

- **Case fields save while you type.** Store number, model number, RITM, case number and SFDC IDs are saved quietly
  half a second after the last key. The history line ("Model number updated") is still written once, when the field is
  left, as before. Account, status and severity lists save when picked, as before.
- **Closing a case by accident, or opening another case from an alert, keeps what was typed.** Entries still waiting
  for their button (new checklist item, work/part order Task ID/label, maintenance window dates, revisit) are kept with
  the case (case field `dft`, saved in the database). They are shown again when the case is opened, on any screen.
  Nothing is added until its button is pressed, and once it is, that kept entry is cleared. All buttons are unchanged.
- **Nothing visible.** No message, redraw or waiting while saving. The "Reconnecting" badge appears only if a
  database outage lasts more than 45 seconds. Unsaved changes are kept and sent automatically meanwhile.
- Tests: `tests/keep_on_close.js` (new, real browser) and `tests/typing_keep.js` (updated).

## Fix: the coordinator on duty is always Unavailable · COD (Nov 18, 02:00)

- Before, the aux changed only at the moment someone picked the coordinator on duty on an updated screen. A duty set
  earlier, or a status changed by an older screen, stayed Available.
- Now `codEnforce()` keeps it right. The screen that runs the hand-overs checks every second, and the coordinator's own
  screen every 5 seconds:
  - the coordinator on duty is set to Unavailable · COD;
  - anyone left on aux COD who is no longer on duty goes back to Available.
- It waits until the schedule and the duty are loaded from the database, so it never acts on half-loaded data.

## Store number: N/A or type it; Weekly report uses the account name for N/A (Nov 18, 02:15)

- In case details, Store number is now a list:
  - **N/A** saves "N/A". It counts as filled, so the case can be closed.
  - **Type store number** shows a box under the list to type the number. The number saves as before, quietly while
    typing, with the history line written when the box is left.
  - Switching from N/A to Type clears the N/A.
- Weekly report (screen and Excel), Account Name column:
  - shows the store number when there is one;
  - shows the account name entered in the case when the store number is N/A;
  - stays blank when nothing is set.

## Faster opening (Nov 18, 02:35)

- **The data sent with the page is ready in memory.** A background thread on the server refreshes it every 3 seconds
  while the app is in use (`WARM_EVERY`, `WARM_IDLE`). Opening the app no longer waits for every collection to be read
  from MongoDB.
- **Only what changed is read again.** Each collection is cached by its own change counter and changed ones are read in
  parallel. Before, any single change made the next page open re-read all collections one after another.
- **Attendance is no longer sent with the page.** The page always reads it from the server with a date filter, so the
  copy was never used (`NO_MIRROR`). It is also no longer pushed to every browser on each sign-in.
- **The font no longer holds up the first screen.** The Google font loads in the background.
- With the kept copy from earlier tonight, a browser that has opened the app before shows the last data immediately,
  then the live data.
- Local measurement with 1,500 cases, 3,000 history lines and 4,000 attendance records: cases on screen in 0.5–0.8 s
  after the page arrives. On Streamlit Cloud, an app that has gone to sleep still needs its wake-up time first; that
  part can't be changed from the app.
- Test: `tests/test_mongo_cache.py` (only changed collections re-read; attendance not sent).

## Keep-awake fixed (Nov 22)
- The workflow uses the **Google Chrome already on GitHub's runners** (no browser download or system packages, the step
  that breaks most often); Playwright's own Chromium is installed only if Chrome is missing, and that step can't fail
  the run.
- `tools/keep_awake.py` clicks *Yes, get this app back up!* wherever it shows (page or inner frame, also again while the
  app starts) and reports the app awake only when the app itself has loaded (IM•LOGIC's own page, Streamlit's `stApp`,
  or Streamlit's health check answering `ok`), not just Streamlit Cloud's outer frame.
- Three attempts of up to 4 minutes. A failed run prints a clear error and keeps a screenshot and the page text as the
  **keep-awake-debug** artifact of the run (Actions → the run → Artifacts).
- Needs the repository secret **`APP_URL`** in the IM•LOGIC repository (it is not shared with the PET repository):
  Settings → Secrets and variables → Actions → New repository secret, value = the IM•LOGIC app's address.

## Keep-awake (Nov 18, 08:45)

- `.github/workflows/keep_awake.yml` runs every 3 hours, and from the Actions tab with "Run workflow".
- It runs `tools/keep_awake.py`, which opens the app in a headless browser.
  - A plain web request (curl/ping) no longer wakes a Streamlit Cloud app: a sleeping app shows "This app has gone to
    sleep" and its "Yes, get this app back up!" button has to be clicked in a browser. The script clicks it, waits
    until the app has loaded, and tries three times before reporting a failure.
- Setup: add a repository secret `APP_URL` (Settings → Secrets and variables → Actions) with the app's address, e.g.
  `https://your-app.streamlit.app`.
- GitHub turns scheduled workflows off after 60 days without commits to the repository. If that happens, re-enable the
  workflow on the Actions tab.

## Fix: ownership history and scorecard timing; tick boxes in the case list (Nov 18, 10:30)

- **"Received" time of a case.** A case that had not been handed over yet used its last-update time as the time its
  first owner received it. So its "received" day moved every time the case was updated, and the first entry of the
  ownership history (written at the first hand-over) carried that wrong time. Now it is the earliest known time of the
  case: its first history line, or any recorded hand-over (`caseStart`, `credOf`, `ownTimeline`). Cases already
  stored are read correctly too; nothing has to be changed in the database.
- **Due reminders after end of shift.** When an agent reaches EOS and nobody is available, their cases stay with them
  until the first agent comes online (the hand-over runs in the open PAT screens). A reminder that fell due in that
  gap used to count as a due miss for the agent who had already gone home.
  - Now it counts for the agent who received the case next, timed from when they received it.
  - If the departed owner acknowledged it first, it stays with them.
  - The Due reminders table explains it: "Due after X's end of shift: counted for Y from when they received the case".
- **Clearer history line.** A hand-over made long after EOS now reads: "X reached end of shift (EOS) at <date, time>;
  nobody was available then: case handed over to Y, the first agent available".
- **Tick boxes beside each case.** "⇄ Transfer cases" now puts a tick box at the start of every open case row in the
  PET Cases list (agents: their own cases).
  - A blue bar above the list shows how many are selected, with "Select all on this page", Clear, "Transfer to" and
    Transfer.
  - Ticking a box does not open the case.
  - "✕ Done selecting" removes the tick boxes. The separate pop-up list is gone.

## Fix: every action is saved and counted in productivity, due misses and the scorecard (Nov 18, 11:45)

- **History lines and attendance are never dropped.** Case history lines (`act`) and attendance records (`att`) that
  could not be saved right away (connection or database trouble) used to be thrown away: after 15 minutes without a
  connection, or 2 minutes after a page reload.
  - They now stay in the browser's outbox and are sent as soon as the database answers.
  - The browser retries every minute and keeps them for up to 7 days.
  - Each is its own record, so sending one late cannot overwrite anything newer.
  - Settings and case saves keep the earlier rules.
- **Reports read the whole period.** The Agent productivity & due misses table, the scorecard, the agent profile and
  the Excel export now read every history entry of the period from the database, one day at a time. One query used to
  stop at 20,000 entries, so a busy month lost entries at random.
  - The scorecard and the Excel export also wait for that data now. Before, only the productivity table loaded it.
- **Older cases are included.** A screen keeps only the 1,000 newest cases. Cases outside those that were worked on in
  the period are now read from the database for the reports. Their updates, received cases and due misses count;
  before, they were left out.
- **Every hand-over gets its history line.** A second automatic hand-over between the same two people on the same day
  was taken for a repeat and not logged. Now each one is logged.
- Nothing else changed.

## Fix: saves without delay, no white-screen hiccup (Nov 18, 16:00)

- **Cause.** The page sent everything it was waiting for in one message to the server. Since 11:45 the reports read a
  whole month of history (and older cases) that way, which made one very large answer. Saves waited behind it (the
  delay), and an answer that big could choke the page (the white screen).
- **Saves first, small messages.** Every message now carries all waiting saves first, then at most 2 list reads and 25
  single reads. The rest follow in the next messages, so a save is never stuck behind a big read.
- **Fewer, smaller report reads.** The period's history is read a week per query instead of a day per query. A week
  that reaches the 20,000-entry cap is read again day by day, so nothing is cut off.
- **Faster typing saves.** Case fields save 0.3 s after the last key (was 0.5 s).
- **Less work in the browser.** The kept copy of the data is written to browser storage every 20 s (was 4 s) and when
  the tab is hidden or closed. Writing it is heavy and could make the page stutter.
- Test: `tests/shim_batching.js` (new).

## Quiet background work; more entries saved in real time (Nov 18, 16:20)

- **No loading or connection notices for short trouble.** Reconnecting, a slow first answer and a passing storage
  error are handled in the background. The small notice at the bottom left appears only if the trouble lasts more
  than a minute. The "MongoDB not connected" warning (a setup problem: nothing is saved) still shows after 6 seconds.
- **No loading sign in the counters.** While the very first data arrives, the counters stay empty instead of showing
  "…". A browser that has opened the app before shows its kept copy straight away.
- **More entries saved while typing.** These save quietly 0.4 s after the last key; the history line or the "Note
  saved" message still comes once, when the box is left, as before:
  - editing a checklist item's text;
  - the scorecard context note.
- Already saved while typing, unchanged:
  - case fields (store, model, RITM, case number, SFDC IDs);
  - entries waiting for their button (new checklist item, work/part order, maintenance window dates, revisit), kept
    with the case.

## Fix: entries save as you type, no waiting (Nov 18, 17:30)

- **Saved on every key.** Case fields (store, model, RITM, case number, SFDC IDs), checklist item edits and the
  scorecard note are handed to the save on every key; there is no pause timer any more. Entries waiting for their
  button are kept with the case 0.15 s after a key (was 0.4 s).
- **No waiting for a pause.** A case is saved within 0.25 s of a change, even while typing continues. Before, each key
  restarted the timer, so nothing was saved until the typing stopped.
- **Saves never wait behind reads.** A message that carries saves now carries only the saves, so its answer comes
  straight back.
- **No flicker back to an older value.** While a save of a case is waiting or on its way, copies of that case coming
  from the server are held back until every save is done.
- Local two-screen check: the second screen showed a store number about 0.2 s after the last key.

## Fix: the app resetting to older data and closing the open case (Nov 18, 18:40)

- **Cause found: server memory.** The server kept read results in memory. Results of an older version stayed until 400
  had piled up, and very large results (a week of history for a report, up to 20,000 entries each) were kept too.
  With several people opening reports, the app's memory filled up and Streamlit Cloud restarted the app. Every open
  page then reloaded, showed its older kept copy, closed the case being worked on, and the live data came back only
  when the app was up again, minutes later.
  - Results with more than 3,000 entries are no longer kept (`READ_CACHE_DOCS`).
  - An older version of a collection is dropped as soon as a newer one is read.
  - At most 200 results are kept (was 400).
  - The size check for pushing data to the browsers now uses a small sample instead of converting a whole collection
    to text on every change, which also used a lot of memory and processor time.
- **Smaller report reads.** Reports read the period's history one day per query again. The page sends them 2 at a
  time, so each answer stays small for the server and for the page.
- **The open case comes back.** If the page reloads for any reason, the case that was open reopens by itself once the
  data is there (if it was open in the last 15 minutes and not closed by the user). Its typed entries are kept, as
  before.
- Tests: `tests/test_mongo_cache.py` (memory stays bounded) and `tests/reopen_after_reload.js` (new, run like
  `live_browser.js`).

## Download all data in one click (Nov 18, 20:00)

- Reports → **⬇ Download all data (Excel)** (managers and coordinators) downloads `PAT_All_Data_<date>.xlsx`.
- **Summary** sheet: when and by whom it was downloaded, and each sheet with its number of records.
- **One sheet per collection**, every record and every field:
  - cases, act (case history), att (attendance), config (settings), ann, mentions, acks, seat, avail, acct, seen;
  - a **Shift schedule (staff)** sheet, one row per person.
- **Formatting:**
  - green header row, frozen, with filters;
  - borders and banded rows;
  - columns sized to their content;
  - times as real dates (yyyy-mm-dd hh:mm, local time);
  - nested values (checklist items, ownership history…) as readable text.
- **Nothing is cut off.** Big collections are read a month at a time (a day at a time if a month is very large).
- Each download is logged ("All data downloaded").

## Nov 19 (01:45): Excel download, CSR only, COD approval, passwords, smoother reloads, clear cache

- **Agent productivity & due misses Excel.**
  - The download waited for every read of the period (up to 50 round trips), which could take very long; it now waits
    at most 20 s for that data.
  - A graph that cannot be drawn within 6 s is left out instead of holding the file.
  - Every cell is now a clean text, number or date (`xv`). A "not a number" or a raw object made Excel repair the file
    on opening and drop its formatting.
  - The page may now send 4 small list reads per message (was 2), so report data arrives faster.
- **CSR only.**
  - Add Case has a "🧾 CSR only" tick box (case field `csr`).
  - A CSR only case has no CE arrival time, maintenance window, Lift / Cabling/HOD tick boxes or revisit, and those
    are not asked for when closing.
  - Its statuses are Ordered, Escalated, Shipped and Delivered, and the case shows a "CSR only" tag.
- **Manual transfers need the coordinator on duty's approval.**
  - A transfer made by hand (Transfer, Next available, or several ticked cases) becomes a request kept with the case
    (field `xreq`). The case shows "⏳ Waiting for approval", and the person who asked can cancel it.
  - The coordinator on duty gets a notice (bottom right, with a sound) listing each request with Approve, Reject and
    Open case.
  - Approved: the case moves to the person asked for (or the next available agent).
  - Rejected: it stays where it was.
  - Both are written in the case history, and the person who asked gets a message.
  - Without a coordinator on duty, or when the coordinator on duty transfers, it happens at once as before. Automatic
    hand-overs and balancing are unchanged.
- **Clear password works.** Every browser used to merge its own older copy of the passwords back in and save it again,
  so a cleared password came back a few seconds later. The database copy now decides; this browser's copy is used
  only right after a change made here, or when the database has none yet.
- **Realtime saving: old conflicting code removed.** The Nov 17 draft keeper still put back case details typed before
  a reload and saved them again, which could overwrite newer values and log them twice. Case details now save while
  typing, so the draft keeper is limited to the Add Case form. Unfinished case entries are kept with the case in the
  database (Nov 18).
- **Reloads no longer show tiles without cases.**
  - The copy of the data kept in the browser moved from localStorage to IndexedDB. localStorage holds only about 5 MB
    of text, so with many cases the copy was too big and dropped.
  - After a reload the dashboard and cases show at once from this copy, while the live data loads in the background.
  - The app's frame now shows the app's background colour while loading, instead of a white flash.
- **Settings → Timezone and Data → "🧹 Clear cache and reload".** It clears this browser's kept copy of the data and
  other copies of database data, then reloads. It never removes saved data: cases, the history of every action,
  attendance and settings are in the database. Unsent changes (outbox), the Add Case draft, the sign-in and the theme
  stay.
- **Outdated code removed** (never used anywhere): `applySnd`, `bulkList`, `nextId`, `saveAruba`. Functionality is
  unchanged.

## Nov 19 (02:30): no interruptions while typing; leaner server

- **The open case no longer refreshes while someone types in it.** Every save made while typing came back from the
  database a moment later. That echo, and each new history line, redrew the whole case under the person typing, so it
  looked as if the case reloaded and a key could be lost. These updates now wait while the cursor is in a case field
  and are shown as soon as the field is left (`caseRedraw`). Saving while typing is unchanged.
- **Leaner server.**
  - Removed the background thread added on Nov 18 that re-read the data every 3 seconds.
  - Removed the extra threads used to read collections in parallel. Unchanged collections still come from memory.
  - Removed the "last use" tracking that only that thread needed.
  - Less memory and processor work means fewer reasons for Streamlit Cloud to restart the app.
- Nothing else changed.
- About page reloads: Streamlit Cloud restarts the app, and every open page reloads, each time new files are pushed to
  GitHub and when the app runs out of memory. Pushing updates outside working hours avoids the first.

## Fix: a cleared profile password stays cleared (Nov 19, 08:20)

- Clearing a password now keeps an empty entry for that profile in `config/profileHashes`, instead of deleting it.
  - Screens still running an older version merge their own saved copy into the database copy and save the result.
    With the entry deleted, their old password filled the gap and came back minutes later.
  - An empty entry in the database now wins over their copy, so nothing is saved back.
- When two copies of the same profile meet, the cleared one wins (`normalizeProfileHashes`).
- Setting a new password later works as before. Only the password section changed.

## New log-in picture (Nov 19, 09:00)

- The log-in page uses the new team picture: web 1672×941 and mobile 937×1678 (both WebP, inside `web/pet_station.html`).
- Every face keeps its seat id, so claimed faces stay claimed and every profile is unchanged. Only the face areas were
  re-measured for the new pictures (`SEAT_GEO_B`, `LP_B`).
- New face `d1`: **Maricar Dela Cruz**, front row in the green blazer, next to Jeff Bote.
  - Role "Director", with the same access as the managers (`MGR_SEATS_B`, `MGR_ROLES`).
  - Like the managers she is not part of the shift schedule and gets no cases (`isMgr` also recognizes "Director").
