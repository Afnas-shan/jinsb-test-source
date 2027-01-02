// GlassBadge by Afnas, for jinsb
// Event-driven only: no timers, no polling.

const BADGE = "SBIconBadgeView";
const SCALE = 0.85;
const GLASS_TAG = 7342;

// First switched-on entry wins. Values are [red, green, blue, alpha].
// Glass uses a clear background so the system glass shows through.
const STYLES = [
  ["purple", [0.55, 0.35, 1, 0.9]],
  ["blue", [0.2, 0.6, 1, 0.9]],
  ["black", [0.05, 0.05, 0.05, 0.85]],
  ["glass", [0, 0, 0, 0]],
];

// Cached settings, so hooks stay cheap.
let enabled = true;
let hidden = false;
let liquid = false;
let bounce = false;
let tint = null; // null = stock badge
let glassAlpha = 0.12;
let didHide = false; // restore alpha only if this tweak changed it

function attempt(label, work) {
  try {
    work();
  } catch (e) {
    log("[GlassBadge] " + label + " error", e);
  }
}

function readSettings() {
  hidden = enabled && !!pref("hide");
  bounce = enabled && !hidden && !!pref("bounce");

  const value = Number(pref("glassAlpha"));
  glassAlpha = value >= 0 && value <= 1 ? value : 0.12;

  // Without system glass, the Glass switch leaves the stock badge.
  const hasGlass = !!cls("UIGlassEffect");
  const style = enabled && !hidden && STYLES.find(([key]) => pref(key) && (key !== "glass" || hasGlass));
  liquid = !!style && style[0] === "glass";
  tint = null;
  if (style) attempt("color", () => {
    tint = cls("UIColor").colorWithRed_green_blue_alpha_(...style[1]);
  });
}

function makeGlass(frame) {
  const effect = cls("UIGlassEffect").effectWithStyle_(glassAlpha > 0.5 ? 1 : 0);
  const glass = cls("UIVisualEffectView").alloc().initWithEffect_(effect);
  glass.setCornerConfiguration_(cls("UICornerConfiguration").capsuleConfiguration());

  // A separate glass group, so the icon's glass doesn't cover the badge.
  const group = cls("UIVisualEffectView").alloc()
    .initWithEffect_(cls("UIGlassContainerEffect").alloc().init());
  group.setTag_(GLASS_TAG);

  for (const view of [group, glass]) {
    view.setFrame_(frame);
    view.setAutoresizingMask_(18); // flexible width and height
    view.setUserInteractionEnabled_(false);
  }
  attempt("glass alpha", () => glass.setAlpha_(0.35 + glassAlpha * 0.65));
  group.contentView().addSubview_(glass);
  return group;
}

function removeGlass(badge) {
  const old = badge.viewWithTag_(GLASS_TAG);
  if (old) old.removeFromSuperview();
}

function updateGlass(badge) {
  if (!liquid) return removeGlass(badge);
  const old = badge.viewWithTag_(GLASS_TAG);
  if (old) old.setFrame_(badge.bounds());
  else badge.insertSubview_atIndex_(makeGlass(badge.bounds()), 0);
}

// zPosition only orders siblings, so also raise every wrapper
// between the badge and its icon view.
function raise(badge) {
  const iconClass = cls("SBIconView");
  const chain = [];
  let view = badge;
  let found = false;
  for (let i = 0; i < 4 && view && view.superview(); i++) {
    chain.push(view);
    view = view.superview();
    if (view.isKindOfClass_(iconClass)) {
      found = true;
      break;
    }
  }
  for (const item of found ? chain : [badge]) {
    item.layer().setZPosition_(999);
    if (item.superview()) item.superview().bringSubviewToFront_(item);
  }
}

// Each step is guarded, so one failure can't block the others.
function styleBadge(badge) {
  attempt("hide", () => {
    if (hidden) badge.setAlpha_(0);
    else if (didHide) badge.setAlpha_(1);
  });
  attempt("raise", () => raise(badge));
  attempt("glass", () => updateGlass(badge));
  attempt("tint", () => badge.setOverrideBadgeBackgroundColor_(tint));
  attempt("scale", () => badge.setValue_forKeyPath_(tint ? SCALE : 1, "layer.transform.scale"));
}

// A spring from one value to rest. Core Animation removes it when done.
function addSpring(layer, keyPath, from, to, damping, duration) {
  const spring = cls("CASpringAnimation").animationWithKeyPath_(keyPath);
  spring.setFromValue_(from);
  spring.setToValue_(to);
  spring.setStiffness_(400);
  spring.setDamping_(damping);
  spring.setDuration_(duration);
  layer.addAnimation_forKey_(spring, "glassBadge." + keyPath);
}

// Pop in, then wiggle to a stop. Plays once.
function playPop(badge) {
  attempt("pop", () => {
    const size = tint ? SCALE : 1;
    const layer = badge.layer();
    addSpring(layer, "transform.scale", size * 0.4, size, 14, 0.45);
    addSpring(layer, "transform.rotation.z", 0.35, 0, 8, 0.7); // radians
  });
}

function refresh() {
  readSettings();
  for (const badge of views(BADGE)) {
    attempt("reset", () => removeGlass(badge)); // rebuild with new settings
    styleBadge(badge);
  }
  didHide = hidden;
}

// Keep SpringBoard from undoing the style.
hook(BADGE, "setAlpha:", (self, orig, alpha) => orig(hidden ? 0 : alpha));
hook(BADGE, "setOverrideBadgeBackgroundColor:", (self, orig, color) => orig(tint || color));
hook(BADGE, "layoutSubviews", (self, orig) => {
  orig();
  if (tint) attempt("raise", () => raise(self));
});

// Style badges that appear later.
hook(BADGE, "didMoveToWindow", (self, orig) => {
  orig();
  if (hidden || tint || bounce) after(0, () => {
    if (!self.window()) return;
    styleBadge(self);
    if (bounce) playPop(self);
  });
});

onPrefs(refresh);
onSwitch(on => {
  enabled = on;
  refresh();
});
refresh();
