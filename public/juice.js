// Strictly presentation-only tactile juice: Balatro-grade micro-hitstop timing,
// impact frame classes, synergy detection and animated score-step popups.
// Never imports or mutates game state or simulation ticks. Everything returns
// zero delay / no-op when prefers-reduced-motion: reduce is active.

const COPYCAT_ID = 8;
const BOUNTY_ID = 7;

const NONE = Object.freeze({
  tier: 0,
  hitstopMs: 0,
  flash: false,
  shakePx: 0,
  synergy: false,
  partnerSlot: -1,
  callout: "",
});

export function isReducedMotion(override) {
  if (typeof override === "boolean") return override;
  return Boolean(
    typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
  );
}

function findCopiedSlot(band, fromIndex) {
  if (!Array.isArray(band) || fromIndex < 0) return -1;
  for (let i = fromIndex + 1; i < band.length; i++) {
    if (band[i]?.id !== COPYCAT_ID) return i;
  }
  return -1;
}

export function classifyStepImpact(
  step,
  { speed = 1, catProcs = 0, band = [], reducedMotion } = {},
) {
  if (!step || isReducedMotion(reducedMotion)) return NONE;
  const pace = Math.sqrt(Math.max(1, Number(speed) || 1));
  const xm = Number(step.xm) || 0;
  const dm = Number(step.dm) || 0;
  const dc = Number(step.dc) || 0;
  const isCat = step.cat !== undefined;
  const isCopycat = isCat && band[step.cat]?.id === COPYCAT_ID && step.voice !== COPYCAT_ID;
  const partnerSlot = isCopycat ? findCopiedSlot(band, step.cat) : -1;
  const synergy = Boolean(
    (isCopycat && partnerSlot >= 0) || (isCat && catProcs >= 2 && (xm >= 1.5 || dc > 0)),
  );

  // Tier 3: Jackpot synergies (e.g. Bounty Cat × Copycat, huge ×Mult procs)
  if ((synergy && (xm >= 2 || dc > 0 || (isCopycat && step.voice === BOUNTY_ID))) || xm >= 3) {
    const callout =
      isCopycat && step.voice === BOUNTY_ID
        ? "COPYCAT × BOUNTY!"
        : synergy
          ? "SYNERGY!"
          : step.voice === BOUNTY_ID
            ? "BOUNTY ×3.5!"
            : `MEGA ×${xm}!`;
    return {
      tier: 3,
      hitstopMs: Math.round(92 / pace),
      flash: true,
      shakePx: 5,
      synergy,
      partnerSlot,
      callout,
    };
  }

  // Tier 2: Heavy multiplier procs (Glass ×2, Lead ×1.5, Hot +5, Chain/Rare/Quake, Copycat echo)
  if (synergy || xm >= 1.5 || dm >= 5 || dc > 0) {
    const callout = synergy
      ? "SYNERGY!"
      : xm >= 2
        ? `×${xm} MULT!`
        : xm > 1
          ? `×${xm}!`
          : dc > 0
            ? `+$${dc}!`
            : `+${dm} MULT!`;
    return {
      tier: 2,
      hitstopMs: Math.round(58 / pace),
      flash: true,
      shakePx: 3,
      synergy,
      partnerSlot,
      callout,
    };
  }

  // Tier 1: Crisp tile finish / cat / +mult hit
  if (isCat || dm > 0 || step.mod === "foil" || step.mod === "mosh") {
    return {
      tier: 1,
      hitstopMs: Math.round(28 / pace),
      flash: false,
      shakePx: 1.5,
      synergy: false,
      partnerSlot,
      callout: "",
    };
  }

  return NONE;
}

export function classifyWordLanding({
  total = 0,
  goal = 0,
  length = 0,
  catProcs = 0,
  cleared = false,
  bounty = false,
  golden = false,
  combo = 0,
  speed = 1,
  reducedMotion,
} = {}) {
  if (isReducedMotion(reducedMotion) || total <= 0) return NONE;
  const pace = Math.sqrt(Math.max(1, Number(speed) || 1));

  if (
    cleared ||
    total >= 800 ||
    (goal > 0 && total >= goal * 0.65) ||
    (bounty && golden) ||
    length >= 8
  ) {
    return {
      tier: 3,
      hitstopMs: Math.round(96 / pace),
      flash: true,
      shakePx: 6,
      synergy: catProcs >= 2,
      partnerSlot: -1,
      callout: cleared
        ? "GIG CLEARED!"
        : bounty && golden
          ? "GOLDEN BOUNTY!"
          : bounty
            ? "BOUNTY SLAM!"
            : length >= 8
              ? `${length}-LETTER SLAM!`
              : "JACKPOT!",
    };
  }

  if (
    total >= 250 ||
    (goal > 0 && total >= goal * 0.35) ||
    catProcs >= 2 ||
    bounty ||
    golden ||
    length >= 6 ||
    combo >= 4
  ) {
    return {
      tier: 2,
      hitstopMs: Math.round(60 / pace),
      flash: true,
      shakePx: 3.5,
      synergy: catProcs >= 2,
      partnerSlot: -1,
      callout: bounty
        ? "BOUNTY +10!"
        : golden
          ? "GOLD ×2!"
          : combo >= 4
            ? `COMBO ×${combo}!`
            : catProcs >= 2
              ? "BAND COMBO!"
              : "BIG HIT!",
    };
  }

  if (total >= 100 || length >= 5 || combo >= 2) {
    return {
      tier: 1,
      hitstopMs: Math.round(30 / pace),
      flash: false,
      shakePx: 2,
      synergy: false,
      partnerSlot: -1,
      callout: combo >= 2 ? `COMBO ×${combo}` : "",
    };
  }

  return NONE;
}

export function classifyActionImpact(action, { count = 0, reducedMotion } = {}) {
  if (isReducedMotion(reducedMotion)) return NONE;
  if (action === "pin") {
    return {
      tier: 1,
      hitstopMs: 24,
      flash: false,
      shakePx: 1.5,
      synergy: false,
      partnerSlot: -1,
      callout: "PINNED",
    };
  }
  if (action === "shake") {
    return {
      tier: 2,
      hitstopMs: 38,
      flash: true,
      shakePx: 4,
      synergy: false,
      partnerSlot: -1,
      callout: count > 0 ? `${count} PINNED` : "SHAKE!",
    };
  }
  return NONE;
}

// Apply a brief compositor-only impact frame (contrast rim flash + damped recoil
// after the micro-hitstop freeze-beat). Zero geometry or layout shift.
export function triggerImpactFrame(target, impact, { reducedMotion } = {}) {
  if (!target || !impact || impact.tier <= 0 || isReducedMotion(reducedMotion)) return;
  const flashMs = Math.max(95, impact.hitstopMs + 55);
  if (impact.flash) {
    const tierClass = impact.tier >= 3 ? "impact-tier-3" : "impact-tier-2";
    target.classList.remove("impact-flash", "impact-tier-2", "impact-tier-3");
    // Force style sync only when re-triggering an active flash.
    void target.offsetWidth;
    target.classList.add("impact-flash", tierClass);
    clearTimeout(target._impactTimer);
    target._impactTimer = setTimeout(() => {
      target.classList.remove("impact-flash", "impact-tier-2", "impact-tier-3");
    }, flashMs);
  }
  if (impact.shakePx > 0 && typeof target.animate === "function") {
    const px = impact.shakePx;
    const hold = Math.max(0, Math.min(110, impact.hitstopMs));
    target.animate(
      [
        { transform: `scale(${impact.tier >= 3 ? 0.985 : 0.992})` },
        { transform: `translate(${-px}px, ${px * 0.45}px) scale(${impact.tier >= 3 ? 1.016 : 1.008})`, offset: 0.25 },
        { transform: `translate(${px * 0.85}px, ${-px * 0.4}px)`, offset: 0.52 },
        { transform: `translate(${-px * 0.4}px, ${px * 0.2}px)`, offset: 0.78 },
        { transform: "none" },
      ],
      {
        duration: Math.max(150, 175 + impact.tier * 28),
        delay: hold,
        easing: "cubic-bezier(0.2, 0.85, 0.3, 1)",
      },
    );
  }
}

export function spawnStepPopup(anchor, text, kind = "chip", { big = false, reducedMotion } = {}) {
  if (!anchor || !text || isReducedMotion(reducedMotion)) return null;
  const node = document.createElement("strong");
  node.className = `juice-pop ${kind}${big ? " big" : ""}`;
  node.setAttribute("aria-hidden", "true");
  node.textContent = text;
  anchor.append(node);
  const cleanup = () => node.remove();
  node.addEventListener("animationend", cleanup, { once: true });
  setTimeout(cleanup, 900);
  return node;
}
