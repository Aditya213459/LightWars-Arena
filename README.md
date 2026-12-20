# LightWars AR

The home page is a camera game. Use an HTTPS address on a phone, or localhost on the computer serving the game. The Node server runs all matches, including solo AR. A phone opening an ordinary HTTP LAN address usually cannot start its camera.

## Play with the camera

1. On the main page enter a callsign. Choose **Drone Hunt** and tap **Play solo** or **Create AR room**. For multiplayer, share **Copy invite** or the five-digit code. Friends use **Join with code** at the same HTTPS address.
2. Everyone taps **Enable camera** and allows the rear camera. Allow device motion if prompted. Frames stay on the device. No audio is recorded. The server receives aim angles, control events and the detected card number.
3. Stand still in a clear private area away from stairs and traffic. Use only with consenting friends. Both players should face the same landmark or parallel directions. Tap **Ready** to align forward. The host starts the match. Turn the phone, follow edge arrows and hold **Fire**. Tap the ammo count to reload. Face the landmark and tap **Centre** to correct drift.
4. Clear five waves together, including the Warden. Orange arcs warn of incoming damage. Drone tags restore eight shield points. Survive five seconds to bring back a teammate. If all players go down, the run ends.

Drones share bearings, heights and health across devices. Each phone uses its own orientation sensor relative to the calibrated direction, with touch dragging when motion is unavailable. This is rotational AR. The game has no room mesh, position tracking, surface occlusion or automatic shared physical anchors. GPS isn't used.

## Play with cards

Select **Teams** or **Free for all** for two to four players. Print `/markers.html` in colour. Assign each card to the player shown in the lobby and put it on a stationary flat surface. Aim only at the cards. Keep the black border in view and centre the coloured dot until the opponent's name appears. Even illumination helps. Shooting a teammate or your own card cannot score. Team Clash ends at 20 tags and Free for All at 12, or after four minutes. Use **Switch squad** before starting to team up.

The server checks cooldowns, ammo, damage, teams and scoring. Card readings come from the browser and depend on lighting. Use private rooms with trusted friends. This game does not detect or identify people.

## Optional virtual arena

Open `/arena.html` for the WebGL game. It uses separate five-digit rooms. The local network instructions and movement controls below apply to this mode. The server, rendering code, art and fonts are included. No external packages or API keys are needed.

## Run on a computer

1. Install Node.js 22.13 or newer. Node 24 is the tested runtime.
2. Extract the entire ZIP. On Windows double-click **Start-LightWars.cmd**. On macOS or Linux open the extracted project folder in a terminal and run `npm start`.
3. Open http://localhost:8080/arena.html on the host computer for the virtual arena. Keep the server window open. Stop it with Ctrl+C.
4. For a quick test, open a second tab, create a room in the first and join from the second. Use the pilot icon to choose a callsign before joining.

## Connect phones and other computers

Connect everyone to the same private Wi-Fi. Start the server once on a computer. Each player opens the **Same Wi-Fi** address printed in the server window, for example `http://192.168.1.25:8080/arena.html`. Use your computer's real address. If the address is missing, check its Wi-Fi IPv4 address. Localhost always refers to the device displaying the page.

The host selects a mode and presses **Create room**. Friends use **Join room** and enter the five digits, or open the invite link and confirm. Choose weapons and teams in the lobby. The host selects a map and presses **Start match**. A code belongs to one server. Separate copies of the server cannot share a match.

If only the host can connect, check that the devices can reach each other on the private network. Guest networks sometimes isolate devices. Check the host's private-network firewall permissions for Node. Keep the server running while playing.

## Play over the internet

Run the folder as one persistent Node web service with WebSocket upgrade support. A Dockerfile is included. Deploy the project root, use `npm start`, and configure the service's HTTPS domain. The server reads the platform's PORT variable and exposes GET /health. Proxy WebSocket upgrades on /arena and / for the camera game. Set ALLOWED_ORIGIN to the exact site origin such as `https://your-domain.example` without a trailing slash. Use one instance because rooms live in memory. Open the same HTTPS address on each device.

A static file host alone cannot run the server. This download has no public deployment. Designed for private matches with friends. Room codes are invitations, not account authentication. There is no persistent account service, global matchmaking, moderation service, or production-scale load testing.

## Match rules

| Mode | Players | Objective |
| --- | --- | --- |
| Drone Hunt | 2 | Clear five waves including the Warden. If a partner falls, survive five seconds for their respawn. Both down ends the run. |
| Team Clash | 2–8 | Choose Tide or Ember with up to four per squad. Both teams need a player. Friendly fire is off. First to 20 or highest score after four minutes wins. |
| Free for All | 2–8 | First to 12 or highest score after four minutes wins. |
| Solo practice | 1 | A shorter roster of drones. One life and no career XP. |

Skyline has long sight lines. Crossfire has a central tower and side lanes. Jump over low barriers and use tall cover to break line of sight. Health regenerates after almost five seconds without damage. New waves heal surviving pilots. Firing ends spawn protection.

## Controls

| Action | Desktop | Touch |
| --- | --- | --- |
| Look | Click the arena to capture the mouse, then move it. Esc releases capture. Drag if capture is unavailable. | Swipe outside the stick |
| Move and sprint | WASD and Shift | Push the left stick to its edge to sprint |
| Fire | Hold left mouse | Hold the large crosshair and drag to aim |
| Aim | Hold right mouse | Tap the smaller scope |
| Jump and reload | Space and R | Up arrow and circular arrow |
| Squad ping | Q | Pin below the map |
| Scores and menu | Hold Tab for scores. P opens the menu | Menu at top right |

The settings menu offers aim sensitivity, calm effects, render resolution and audio. Try Performance on integrated graphics. Landscape is recommended for touchscreens. The menu does not pause multiplayer matches.

## What synchronizes

The client sends controls and aim angles through a WebSocket. The server simulates each room at 40 ticks per second and broadcasts snapshots at 20 Hz. Movement is predicted locally. The server checks cover, range, ammunition, reloads, cooldowns and teams, and runs drone movement, damage, respawns and scores. Squad pings only go to teammates. The browser draws the world and interpolates other pilots.

A dropped socket reserves the player's slot for 20 seconds while the same open page reconnects. Refreshing or closing the page loses the reconnect token. Leaving transfers host control when possible. In a PvP match the remaining side wins if every opponent leaves. A server restart clears rooms. Local callsign, XP and preferences are stored per browser.

## Original camera mode

**How to play → Open classic four-digit camera tag** opens the earlier four-digit marker-colour game in a separate lobby system. It includes the original simulation. The camera needs HTTPS or localhost. It stays on the device. Play only with consenting friends in a clear area and stay aware of your surroundings. This mode relies on marker colours and lighting. Its hit detection has different limitations from the 3D server. Camera and arena codes are separate.

## Development

Run `npm test` to execute the included tests. AR tests exercise a simulated camera client, orientation math, card recognition, shared hits and boss battles. They cover the original server, live socket clients, co-op completion, eight-player state, team rules and a simulated client with graphics and DOM test doubles. Physical devices and hosted network latency need separate testing.

Run `node tools/practice.js` to generate LightWars-Practice.html, a standalone offline solo build. Open the file in a modern browser with WebGL.

- client/ar.js, client/drone.js and client/tracking.js handle the camera, overlay, aiming and local card checks.
- server/ar.js implements shared drone bearings and card battles.
- client/world.js holds shared movement, cover and weapon definitions.
- client/render.js builds WebGL scenery, pilots, blasters and drones.
- client/game.js handles controls, prediction, effects and the HUD.
- client/app.js drives menus, room management, progression and connections.
- server/server.js hosts the game and manages sessions.
- server/match.js runs the authoritative 3D simulation.
- server/camera.js and client/camera.html preserve the original camera game.
- server/ws.js handles WebSocket frames.

The menu uses original generated key art. The arena uses procedural geometry. Barlow Condensed and DM Sans are distributed with their SIL Open Font License files under client/art.

## Deploy on Render

This repository includes a Render Blueprint in `render.yaml`. Push the project files to GitHub, then on Render choose **New → Blueprint** and connect `Aditya213459/LightWars-Arena`, branch `main`. Render reads the Blueprint and creates a public Node web service named `lightwars-arena` with `npm ci`, `npm start`, Node 24.24.0, and `/health` checks.

Set `ALLOWED_ORIGIN` to the exact public origin Render assigns, for example `https://lightwars-arena.onrender.com`, without a trailing slash. Save the variable and redeploy. The app accepts browser WebSocket upgrades from that origin. Keep a single service instance because room and reconnect state is held in memory. A restart clears rooms. Use a paid always-on plan if you need to avoid free-service sleeping and cold starts.

After deploy, open the service URL. The server's `/health` endpoint should respond with `ok`. Create a room and join it from a second browser or device to check WebSockets. Share the Render URL and five-digit room code with friends. Since Render uses HTTPS, camera mode can request camera permission.

Render Web Services bind the app's configured port on `0.0.0.0`. The included server reads Render's `PORT` variable and listens on `0.0.0.0`. Render's health check uses `/health`. See [Render web services](https://render.com/docs/web-services), [health checks](https://render.com/docs/health-checks), and [Node version settings](https://render.com/docs/node-version).
