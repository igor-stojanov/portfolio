# Igor Stojanov - Portfolio

A single-page, static portfolio site. Plain HTML5 + CSS3 + vanilla JS - no framework, no build step, no bundler. Any static host will serve it with zero configuration.

Live: https://igor-stojanov.github.io/portfolio/

```
/index.html
/css/redesign.css
/js/scene.js            # 3D particle scene and scroll logic
/js/main.js             # contact form (validation, Formspree, toast)
/assets/resume.pdf      # downloads as "CV_Igor Stojanov.pdf"
/assets/favicon.svg
```

## How the page works

The background is a full-screen WebGL particle scene built with [Three.js](https://threejs.org), loaded from the jsDelivr CDN with a dynamic `import()` (no install, no bundler). Every `<section data-stage>` owns one particle shape, defined in `js/scene.js`:

| Section | Shape |
|---|---|
| Introduction | Agent graph (query, planner, LLM, retriever, ...) |
| DocChat | Stack of pages, one cited page pulled out |
| ResearchAgent | ReAct loop: think, search, observe, answer |
| Enterprise work | Sealed cube with three cores |
| Experience | Career helix, one node per role |
| Stack and background | Skill clusters as an embedding space |
| Contact | Two nodes ("you", "igor") joined by strands |

Scrolling between sections morphs the particles from one shape, through a loose cloud, into the next. All text is ordinary HTML, so it stays readable without WebGL and with `prefers-reduced-motion`.

To add or reorder a section, keep the `data-stage` sections and the `STAGES` list in `js/scene.js` in the same order.

## Preview locally

Serve it with a simple local server:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`. An internet connection is needed for the fonts and Three.js.

## Contact form and booking

- The form posts to Formspree (endpoint in the `<form action>` in `index.html`) and shows a toast for success or error, with no page reload.
- "Book a 30-minute call" links out to Calendly.

## Deploying

GitHub Pages serves the `main` branch root. Pushing to `main` updates the live site within a minute or two.
