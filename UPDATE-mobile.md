# Mobile polish update

New files (phones only, all rules sit inside max-width media queries so desktop is unchanged):
- `mobile.css`      loaded last in `app.html`
- `home-mobile.css` loaded after `home.css` in `index.html`

What changed on phones: nothing under 12px; headings stack above their sub-text; roomier cards and page spacing; 40-46px tap targets; popups become bottom sheets; chapter rows in Quiz/Mock/Subject pages tightened; larger quiz options and reading text.
To undo: delete the two new <link> tags (and the two CSS files).
