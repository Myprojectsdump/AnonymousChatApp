/**
 * 256 visually distinct emojis: one hash byte selects one entry.
 *
 * The order is part of the fingerprint format. Reordering or replacing an entry makes
 * two app versions show different emojis for the same pair of keys.
 */
const TABLE = [
  '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔',
  '🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞',
  '🐜 🦂 🐢 🐍 🦎 🐙 🦑 🦐 🦀 🐡 🐠 🐬 🐳 🦈 🐊 🐘',
  '🦏 🐪 🦒 🐃 🐏 🦌 🐓 🦃 🐇 🦔 🐾 🐉 🌵 🎄 🌲 🌴',
  '🌱 🍀 🍁 🍄 🐚 🌾 💐 🌷 🌹 🌸 🌻 🌙 🌟 🔥 🌈 🌊',
  '🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🍍 🥥 🥝 🍅 🍆 🥑',
  '🥦 🥒 🌽 🥕 🥔 🍠 🥐 🍞 🥨 🧀 🥚 🥞 🥓 🍗 🌭 🍔',
  '🍟 🍕 🥪 🌮 🥗 🍝 🍜 🍣 🍤 🍙 🍧 🍦 🍰 🎂 🍭 🍫',
  '🍿 🍩 🍪 🌰 🍯 🥛 🍼 🍵 🥤 🍺 🍷 🍹 🥄 🍴 🧂 🧊',
  '⚽ 🏀 🏈 🎾 🏐 🎱 🏓 🏸 🥊 🎯 ⛳ 🎣 🎽 🛹 🎿 🏆',
  '🎨 🎬 🎤 🎧 🎹 🥁 🎷 🎺 🎸 🎻 🎲 🎳 🎮 🎰 🧩 🎪',
  '🚗 🚕 🚌 🏁 🚓 🚑 🚒 🚚 🚜 🚲 🛵 🚨 🚠 🚂 🚁 🚀',
  '🛸 ⛵ 🚤 🚢 ⚓ 🚧 🚦 🗿 🗽 🗼 🏰 🎡 🎢 ⛲ 🌋 ⛺',
  '🏠 🏭 🏥 🏦 ⛪ ⌚ 📱 💻 💾 📷 🎥 📞 📺 📻 🧭 ⏰',
  '🔋 🔌 💡 🔦 🧯 💸 💎 🔧 🔨 🔩 🧲 💣 🔪 🔮 🔭 🔬',
  '💊 💉 🧬 🔑 🚪 🧸 🎁 🎈 📦 📜 📅 📚 📎 📌 🔒 👑',
].join(' ')

export const FINGERPRINT_EMOJIS: readonly string[] = TABLE.split(' ')
