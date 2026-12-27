# Splav Strike

A bowling party game for the browser. A computer or TV shows the lane; phones are the controllers.

## Run it on your computer

1. Install Node.js 18 or newer.
2. In this folder, run `npm install`, then `npm start`.
3. Open http://localhost:3000.

Phones on the same wifi can join by QR code. Over plain http they flick the ball, because browsers only share motion with https pages.

## Put it online with Render (swinging works there)

1. Upload this folder to a new GitHub repository. Leave out `node_modules`.
2. In Render, choose New, Web Service, and pick the repository.
3. Build command: `npm install`. Start command: `npm start`. No environment variables.
4. Open the https address Render gives you on the big screen and scan the code.

## Playing with friends elsewhere

The WhatsApp, Viber and Copy link buttons send an invite link. On a phone it opens the controller with the lane shown on top. On a computer it opens a live view of the lane, and that friend scans the code with a phone to bowl. The host's game has to stay open and in front.

## Files

- `server.js`: serves the page and passes messages between devices
- `public/game.js`: the big screen, rules and throws (`fromPhone` turns a swing into a throw)
- `public/pad.js`: the phone controller
- `public/view.js`: the 3D scene; `characters.js`: the bowlers and their editor
- `public/watch.js`: live view for friends and for the phone
- `public/physics.js`: ball and pins; `score.js`: ten-pin scoring
- `public/settings.js`: every setting, its range and default
- `public/invite.js`, `hud.js`, `sound.js`, `net.js`: invites, scorecards, sound, connection
