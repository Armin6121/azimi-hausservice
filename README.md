# Azimi Hausservice

## Lokal starten
1. Node.js (aktuelle LTS-Version) von nodejs.org installieren.
2. ZIP entpacken, Terminal im Ordner `azimi` öffnen.
3. 3D-Modell als `public/house.glb` ablegen (ohne Datei erscheint ein Ersatzhaus).
4. Fotos nach `public/images/` kopieren: `dachrinne-vorher.webp`, `dachrinne-nachher.webp`,
   `garage-vorher.webp`, `garage-nachher.webp`, `balkon-vorher.webp`, `balkon-nachher.webp`.
5. `npm install`
6. `npm run dev` und die angezeigte Adresse öffnen (meist http://localhost:5173).

## Kamera anpassen
In `src/Scene.jsx`: `ROTATION_Y` dreht das Haus, `SHOTS` legt je Abschnitt Position und Blickziel fest.

## Online stellen
**Vercel:** Projekt zu GitHub hochladen, auf vercel.com "Add New > Project", Repository wählen,
Framework "Vite", "Deploy".

**Netlify (ohne GitHub):** `npm run build` ausführen und den Ordner `dist` auf app.netlify.com/drop ziehen.
**Netlify (mit GitHub):** "Add new project", Build command `npm run build`, Publish directory `dist`.

Die eigene Domain lässt sich danach in den Projekteinstellungen verbinden.
