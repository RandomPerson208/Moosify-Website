// What things really cost. Must match the products in assets/moosify.js (a test checks).
export const CATALOG = new Map([
  ["ophone-o1", { name: "OPhone O1", price: 199 }],
  ["ophone-o2", { name: "OPhone O2", price: 249 }],
  ["ophone-o3", { name: "OPhone O3", price: 299 }],
  ["ophone-o4", { name: "OPhone O4", price: 349 }],
  ["ophone-o5", { name: "OPhone O5", price: 449 }],
  ["ophone-o6", { name: "OPhone O6", price: 599 }],
  ["donut-sprinkle", { name: "Rainbow Sprinkle Box", price: 18 }],
  ["donut-chocolate", { name: "Triple Chocolate Stack", price: 22 }],
  ["donut-party", { name: "Shelf Party Dozen", price: 34 }],
  ["air-cloud", { name: "Cloud Hopper Ticket", price: 59 }],
  ["air-snack", { name: "Snack Class Upgrade", price: 29 }],
  ["air-world", { name: "World Tour Pass", price: 149 }],
  ["cell-tiny", { name: "Tiny Text Plan", price: 12 }],
  ["cell-unlimited", { name: "Unlimited Moose 5G", price: 35 }],
  ["cell-family", { name: "Family Plan", price: 89 }],
  // Christmas presents: free, and not listed in the shop.
  ["gift-ophone-o1", { name: "OPhone O1 (Used)", price: 0 }],
  ["gift-donut", { name: "Donut (Stale)", price: 0 }]
]);
