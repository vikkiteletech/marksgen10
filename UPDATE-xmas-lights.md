# Christmas lights on the QR (physics version)

Copy these 5 files over the same files in your project (xmas.css and xmas.js are new):

- xmas.css   (new)
- xmas.js    (new: the swaying lights)
- app.js     (Pay with UPI box uses the lights)
- admin.js   (adds the "Christmas lights on the QR" setting)
- app.html   (loads the two new files)

No database changes. In Admin panel > Settings, the new box "Christmas lights on the QR" takes:
  auto  = on from 1 Dec to 6 Jan, then back to a plain QR by itself (default if left empty)
  on    = always on
  off   = always off
