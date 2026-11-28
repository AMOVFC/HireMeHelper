# Permission justifications (for the Chrome Web Store listing)

| Permission   | Why                                                                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`    | Saves the profile and saved answers locally.                                                                                                 |
| `sidePanel`  | The main UI lives in the side panel.                                                                                                         |
| `activeTab`  | Fill the current tab on unsupported sites, only when the user asks.                                                                          |
| `scripting`  | Inject the filler into that tab on demand.                                                                                                   |
| Host matches | Greenhouse, Lever, Ashby, Workday (myworkdayjobs.com, myworkdaysite.com) iCIMS (icims.com) and Avature (avature.net) application pages only. |
