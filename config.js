/* =====================================================================
   BIRTHDAY SURPRISE — SETTINGS
   Edit only this file: name, date, captions, letter, everything.
   All text is in English, except the letter (Hinglish).
   ===================================================================== */

window.BIRTHDAY = {
  // Her name (hero 3D text, cake topper, letter, everywhere)
  name: "Arjoo",

  // Nickname (top bar + photo cards)
  nickname: "Jamuna Ji",

  // Birthday date (YYYY-MM-DD).
  birthDate: "2026-12-07",

  // Your name for the letter sign-off. Leave empty to show "Aapka best friend".
  fromName: "",

  // Portrait used for the 3D particle face in the opening scene.
  // To change it, replace this file (a front-facing photo on a darker
  // background works best) or point this path to another photo.
  portrait: "public/images/arjoo-portrait.jpg",

  // Name used in every "Happy Birthday, ..." (hero, particle text, cake, finale)
  wishName: "Jamuna Ji",

  // Line shown under "Happy Birthday, Jamuna Ji!" once the face has formed
  heroMessage: "Your friendship is the most precious gift I have. Today is all about you ✨",

  // Optional song: put an MP3 in assets/ and write e.g. "assets/song.mp3".
  // Empty = built-in piano melody.
  songUrl: "",

  /* ---------- Her photos (3D photo ring) ---------- */
  herPhotos: [
    { src: "assets/photos/her/her-01.jpg", caption: "That smile... honestly, the sweetest one I know." },
    { src: "assets/photos/her/her-02.jpg", caption: "A smile so bright, even the sunshine would be shy." },
    { src: "assets/photos/her/her-03.jpg", caption: "You look absolutely stunning in a saree ✨" },
    { src: "assets/photos/her/her-04.jpg", caption: "As if even the breeze wants to walk with you." },
    { src: "assets/photos/her/her-05.jpg", caption: "Standing out, even in a crowd." },
    { src: "assets/photos/her/her-06.jpg", caption: "The cutest one with glasses 🤓" },
    { src: "assets/photos/her/her-07.jpg", caption: "That adorable face 😄" },
    { src: "assets/photos/her/her-08.jpg", caption: "Who are you smiling at? 😌" },
    { src: "assets/photos/her/her-10.jpg", caption: "Red really suits you ❤️" },
    { src: "assets/photos/her/her-11.jpg", caption: "Lost in thought, and still the prettiest." },
    { src: "assets/photos/her/her-12.jpg", caption: "Our hard-working, ever-responsible madam ji 👩‍🏫" },
    { src: "assets/photos/her/her-13.jpg", caption: "Simple, genuine, and simply the best." },
    { src: "assets/photos/her/her-14.jpg", caption: "One more flower among the flowers 🌸" }
  ],

  /* ---------- "Our day out": the day we went out (blue shirt day), a swipeable photo pile ---------- */
  dayOut: {
    photos: [
      { src: "assets/photos/dayout/day-01.jpg", tag: "Shopping", caption: "The day began with a mirror selfie at the mall 🛍️" },
      { src: "assets/photos/dayout/day-02.jpg", tag: "Hangout", caption: "Two happy faces, zero plans, one perfect day." },
      { src: "assets/photos/dayout/day-03.jpg", tag: "Selfie", caption: "That fancy ceiling deserved a selfie... and so did we 😄" },
      { src: "assets/photos/dayout/day-04-food.jpg", tag: "Food", caption: "And of course, the best part: the food! 🍔" }
    ],
    note: "One simple day out, and a memory I'll keep <em>forever</em> 💙"
  },

  /* ---------- "Little moments": everyday memories together (collage) ---------- */
  moments: [
    { src: "assets/photos/moments/m-01.jpg", caption: "Campus days and sunny smiles ☀️" },
    { src: "assets/photos/moments/m-03.jpg", caption: "Lunch breaks were always the best part of the day 🍱" },
    { src: "assets/photos/moments/m-05.jpg", caption: "Celebrating Independence Day together 🧡🤍💚" },
    { src: "assets/photos/moments/m-07.jpg", caption: "Cold weather + hot chai = perfect ☕" },
    { src: "assets/photos/moments/m-02.jpg", caption: "Just another workday... made better with you." },
    { src: "assets/photos/moments/m-06.jpg", caption: "Winter days, warm smiles ❄️" },
    { src: "assets/photos/moments/m-04.jpg", caption: "Partners in every deadline 💼" }
  ],

  /* ---------- Funny surprise: a very old photo in a "top secret" file ---------- */
  throwback: {
    src: "assets/photos/throwback.jpg",
    bubble: "Hello? Yes, yes... I'm almost there! Just 5 more minutes! 🏃‍♀️",
    caption: "Some things never change... that <em>\"wait, what?!\"</em> look is still exactly the same 😂",
    ticker: "BREAKING NEWS 🚨 Rare footage of Jamuna Ji on a VERY important phone call · Experts confirm the expression is 100% original · No filters were harmed · Investigation still on: who was on the other side of the call? 📞 · "
  },

  /* ---------- Photos of you two ("Us" section) ---------- */
  usPhotos: [
    { src: "assets/photos/us/us-01.jpg", caption: "Your selfie, my favourite memory", back: "I still smile every time I look at this selfie. Thank you, Jamuna Ji 😄" },
    { src: "assets/photos/us/us-02.jpg", caption: "Together on every journey", back: "Wherever we go, the road feels easier with you around." },
    { src: "assets/photos/us/us-03.jpg", caption: "Always there whenever I needed you", back: "When everything felt hard, you quietly sat by my side. I will never forget that." },
    { src: "assets/photos/us/us-04.jpg", caption: "Lunch, long talks and lots of laughter", back: "Even the simplest day becomes memorable with you." }
  ],

  // Quote under the "Us" photos (<em> = highlighted)
  usNote: "Whenever I needed someone, you stood by me. Not everyone knows how to <em>be a true friend</em> like that.",

  /* ---------- Thank-you lines (light up one by one while scrolling) ---------- */
  thankYouLines: [
    "When I couldn't believe in myself, you did.",
    "Whenever I needed you, you were there without me even asking.",
    "You supported me through every difficulty, and stood by our friendship with all your heart.",
    "For all of this, thank you from the bottom of my heart, Jamuna Ji. 🙏",
    "My best friend. ❤️"
  ],

  /* ---------- Letter (kept in Hinglish) ---------- */
  letterSign: "Hamesha saath,",
  letter: [
    "Pata hai, ye website banate waqt main bas ek hi cheez soch raha tha: aap ise dekh ke muskurao. Bas itna hi.",
    "Kuch log zindagi mein aate hain aur sab kuch thoda aasaan bana dete hain. Aap unme se ho. Jis tarah aapne har waqt mera saath diya aur dosti nibhayi, waisa bahut kam log kar paate hain.",
    "Jab mujhe sabse zyada zaroorat thi, aap bina kuch kahe mere saath khadi rahi. Aapki wo help, wo patience, wo \"tension mat lo, ho jaayega\"... sab yaad hai mujhe. Har ek baat. Iske liye dil se thank you.",
    "Aaj aapka din hai, Jamuna Ji 😄 Main chahta hoon aap aaj aur hamesha aise hi hasti raho, aur apne saare sapne poore karo.",
    "Happy Birthday, Jamuna Ji. Thank you for being you. ❤️"
  ],

  /* ---------- Final message ---------- */
  finale: {
    title: "Happy Birthday",
    line: "My best friend and my biggest support. May every wish of yours come true this year, and may you always keep smiling just like this. ✨"
  }
};
