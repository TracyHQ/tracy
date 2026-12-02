# Visual contract — tracy-vega (P1)

Reference: the stand at `127.0.0.1:18082` and its renders in the evidence dir (`render/`). Design values: `docs/design-system.md` of the
product agent docs (file and line evidence there), not repeated here.

- **Themes**: `html[data-theme=light|dark]` (also `data-bs-theme`, class `t4-dark`), cookie `ja_vega-theme`; `?theme=dark|light` forces a theme at first paint and writes no cookie. Accent royal blue `#1d4ed8`; headings `#050505`, body grey `#757575`, footer `#121316`, header black with white menu text.
- **Fonts**: Inter Tight for body, headings and menu (weights 400/500/600/700). h1 58, h2 48, h3 32, h4 24, h5 18, h6 14 px at 1400 px and wider; below 1400 h1 34 h2 32; below 992 h1 30 h2 28 h3 24; below 576 h1 28 h2 26 h3 24 h4 22. Hero title 56/48/40/34 weight 600. Eyebrow pill 12 px 600 uppercase.
- **Chrome**: header overlapping the first band (logo, main menu with two mega panels under Services and Portfolio, Contact info block with phone and button, theme toggle), off-canvas menu below 992 px, masthead title band on inner pages, breadcrumbs, footer with four link columns plus company block, newsletter box and copyright.
- **Home** (9899 px at 1440): hero (text + rounded photo carousel with dots) · stats strip · "What we do" six feature cards · testimonials with review badges · "Strategic Technology Partnerships" alternating image/text rows · clients/CTA band · news band · footer.
- **Inner pages**: about (video band, counters, team), services pages, portfolio lists by category and portfolio detail (client, rating, tasks, gallery), blog list and detail, author list, tags, contact (form + info), featured articles.
- **Carousels**: hero photo slider, clients, text slider; AOS fade-in on section titles and block items.
