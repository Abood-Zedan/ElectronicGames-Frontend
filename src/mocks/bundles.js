// Bundle definitions reference existing products. Inventory is never stored here.
export const bundles = [
  {
    id: "playstation-starter",
    name: "The PlayStation Starter Set",
    description:
      "Your console, a second controller, and immersive sound. Ready for the next adventure.",
    price: 2499,
    components: [
      { productId: "ps5", quantity: 1 },
      { productId: "dualsense", quantity: 1 },
      { productId: "headset", quantity: 1 },
    ],
  },
  {
    id: "desk-essentials",
    name: "The Competitive Desk Set",
    description:
      "Precision keys, responsive control, and clear audio for a setup that plays as hard as you do.",
    price: 799,
    components: [
      { productId: "keyboard", quantity: 1 },
      { productId: "mouse", quantity: 1 },
      { productId: "headset", quantity: 1 },
    ],
  },
  {
    id: "dual-display",
    name: "The Duo Station Set",
    description:
      "Two displays and two headsets. Build a shared gaming space with room for both players.",
    price: 2399,
    components: [
      { productId: "monitor", quantity: 2 },
      { productId: "headset", quantity: 2 },
    ],
  },
];
