# Afnas Tweaks — jinsb source

My own tweak source for [jinsb](https://github.com/34306/jinsb).

## Add in jinsb

Sources tab → add:

https://raw.githubusercontent.com/Afnas-shan/jinsb-source/main/

## Upload your own tweak

1. Copy `tweaks/Hello/` to `tweaks/YourTweakName/`
2. Edit `package.json` — change `id`, `name`, `version`, `description`
   - For an app tweak add `"app": "com.example.App"` (bundle id)
3. Edit `tweak.js` — your tweak code
4. Optional: add `icon.png` in the tweak folder
5. Commit / push. GitHub Actions rebuilds `repo.json` + `packages/` automatically.

Do not edit `repo.json` or `packages/` by hand — they are built.
