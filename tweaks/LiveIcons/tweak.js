// LiveIcons 0.3: Core Animation does the moving, so the script only checks every 5s.
const TAG = 7771;
let on = true;

const color = (r, g, b, a) => cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, a);
const night = () => { const h = new Date().getHours(); return h >= 19 || h < 6; };

function box(parent, x, y, w, h, fill, radius) {
  const v = cls("UIView").alloc().initWithFrame_([x, y, w, h]);
  v.setUserInteractionEnabled_(false);
  v.setBackgroundColor_(fill);
  v.layer().setCornerRadius_(radius);
  parent.addSubview_(v);
  return v;
}

function pulse(view, from, to, secs, offset) {
  const a = cls("CABasicAnimation").animationWithKeyPath_("opacity");
  a.setFromValue_(from);
  a.setToValue_(to);
  a.setDuration_(secs);
  a.setAutoreverses_(true);
  a.setRepeatCount_(1e9);
  a.setTimeOffset_(offset);
  a.setRemovedOnCompletion_(false);
  view.layer().addAnimation_forKey_(a, "live");
}

const effects = {
  "com.apple.MobileSMS": { draw(root, s) {
    for (let i = 0; i < 3; i++) {
      const d = s * 0.09;
      const dot = box(root, s * (0.32 + i * 0.135), s * 0.435, d, d, color(0.25, 0.75, 0.3, 1), d / 2);
      pulse(dot, 0.15, 1, 0.5, i * 0.2);
    }
  }},
  "com.apple.Home": { nightOnly: true, draw(root, s) {
    const glow = box(root, s * 0.36, s * 0.48, s * 0.28, s * 0.28, color(1, 0.8, 0.3, 0.55), s * 0.08);
    pulse(glow, 0.2, 1, 2, 0);
  }},
  "com.apple.weather": { nightOnly: true, draw(root, s) {
    [[0.16, 0.18], [0.72, 0.14], [0.84, 0.4], [0.45, 0.1]].forEach(([x, y], i) => {
      const d = s * 0.035;
      pulse(box(root, s * x, s * y, d, d, color(1, 1, 1, 1), d / 2), 0.1, 1, 1.2, i * 0.6);
    });
  }}
};

effects["com.apple.Maps"] = { draw(root, s) {
  const d = s * 0.34;
  const ring = box(root, s * 0.2, s * 0.48, d, d, color(0.1, 0.5, 1, 0.45), d / 2);
  pulse(ring, 0, 1, 1.1, 0);
}};
effects["com.apple.camera"] = { draw(root, s) {
  const d = s * 0.08;
  pulse(box(root, s * 0.74, s * 0.3, d, d, color(1, 0.85, 0.2, 1), d / 2), 0, 1, 0.8, 0);
}};

function effectFor(id) {
  const fx = effects[id];
  return fx && (!fx.nightOnly || night()) ? fx : null;
}

function clear(target) {
  const old = target.viewWithTag_(TAG);
  if (old) old.removeFromSuperview();
}

let logged=false;
function update() {
  if(!logged){logged=true; views("SBIconView").slice(0,20).forEach(icon=>{try{log("LiveIcons diag id="+icon.icon().applicationBundleID()+" img="+!!icon.currentImageView()+" bounds="+icon.currentImageView().bounds());}catch(e){log("LiveIcons diag err "+e);}});}
  views("SBIconView").forEach(icon => {
    try {
      const target = icon.currentImageView();
      if (!target) return;
      let id = null;
      try { id = icon.icon().applicationBundleID(); } catch (e) {}
      const fx = effectFor(id);
      const wanted = on && fx;
      const old = target.viewWithTag_(TAG);
      // rebuild if the view was reused for another app
      if (old && (!wanted || old.accessibilityIdentifier() !== id + night())) old.removeFromSuperview();
      else if (old) return;
      if (!wanted) return;
      const s = target.bounds()[2];
      if (!s) return;
      const root = box(target, 0, 0, s, s, cls("UIColor").clearColor(), 0);
      root.setTag_(TAG);
      root.setAccessibilityIdentifier_(id + night());
      fx.draw(root, s);
    } catch (e) { log("LiveIcons: " + e); }
  });
}

function redraw() {
  views("SBIconView").forEach(i => { try { clear(i.currentImageView()); } catch (e) {} });
  update();
}

onSwitch(state => { on = state; redraw(); });
every(5, update);
update();
