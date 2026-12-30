/* Luxen Seam. No dependencies. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const motion = document.documentElement.classList.contains('motion');
  const { routes, strings } = window.Luxen;
  const say = (text) => { const live = $('[data-live]'); if (live) { live.textContent = ''; requestAnimationFrame(() => { live.textContent = text; }); } };
  const store = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch { /* private mode */ } }
  };

  /* Panels */
  document.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    if (open) {
      const d = document.getElementById(open.dataset.open);
      if (d?.showModal) { e.preventDefault(); d.showModal(); }
      return;
    }
    if (e.target.closest('[data-close]')) e.target.closest('dialog')?.close();
    else if (e.target.matches?.('dialog.panel')) {
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right) e.target.close();
    }
  });

  /* Dropdowns in the navigation close on outside click and Escape */
  const navs = () => $$('.nav details[open]');
  document.addEventListener('click', (e) => navs().forEach((d) => { if (!d.contains(e.target)) d.open = false; }));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') navs().forEach((d) => { d.open = false; $('summary', d).focus(); }); });

  /* Header steps aside on the way down and returns on the way up */
  const head = $('[data-header]');
  if (head && motion) {
    let last = scrollY;
    addEventListener('scroll', () => {
      const y = scrollY;
      if (Math.abs(y - last) < 6) return;
      head.classList.toggle('is-hidden', y > last && y > 160 && !head.contains(document.activeElement));
      last = y;
    }, { passive: true });
    head.addEventListener('focusin', () => head.classList.remove('is-hidden'));
  }

  const Liquid = window.LuxenLiquid;

  /* Pause and play: remembered on this device */
  $$('[data-motion]').forEach((b) => b.addEventListener('click', () => {
    try { localStorage.setItem('luxen-motion', b.dataset.motion); } catch { return; }
    location.reload();
  }));

  /* Hero: two liquids that follow the pointer, wash over each other and shed bubbles */
  if (motion && Liquid) $$('[data-hero]').forEach((hero) => {
    const dark = $('[data-hero-dark]', hero);
    const liquid = new Liquid(hero, dark, { count: 20, amp: 0.045, rmax: 78, cursor: true, follow: 0.35, canvasHost: hero });
    let to = 0.5, v = 0, idle = true, since = 0, k = 1.12;
    liquid.tick = (t, dt) => {
      since += dt;
      if (idle) to = 0.5 + Math.sin(t * 0.38) * 0.045;
      const f = dt * 60;
      v = (v + (to - k) * 0.016 * f) * Math.pow(0.9, f);
      k += v * f;
      liquid.pos = k * liquid.W;
    };
    hero.addEventListener('pointermove', (e) => {
      if (since < 1.4) return;
      const r = hero.getBoundingClientRect();
      idle = false;
      to = 0.66 - ((e.clientX - r.left) / r.width) * 0.32;
    });
    const rest = () => { idle = true; };
    hero.addEventListener('pointerleave', rest);
    hero.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') rest(); });
  });

  /* Footer: ink rising into the page */
  if (motion && Liquid) $$('[data-footer-wave]').forEach((w) => {
    const l = new Liquid(w, w.firstElementChild, { axis: 'y', count: 13, amp: 0.1, rmin: 5, rmax: 30, line: 0 });
    l.tick = () => { l.pos = l.H * 0.7; };
  });

  /* Product page: slow bubbles behind the bottle */
  if (motion && Liquid) $$('[data-pdp-stage]').forEach((stage) => {
    const kind = stage.dataset.pdpStage;
    if (kind === 'plain') return;
    const box = $('.pdp__liquid', stage), ink = document.createElement('div');
    ink.className = 'pdp__ink'; box.append(ink); box.classList.add('is-on'); stage.classList.add('has-liquid');
    const tube = kind === 'toothpaste';
    const l = new Liquid(box, ink, tube ? { count: 14, rmax: 66, amp: 0.05, follow: 0.2 } : { plane: false, sides: 'light', count: 16, rmax: 70, spread: 1.1, rate: 0.8, line: 0.35, ink: 'light' });
    l.tick = (t) => { l.pos = tube ? l.W * (0.5 + Math.sin(t * 0.4) * 0.03) : l.W * 1.02; };
  });

  /* Buttons and cards remember where the pointer came in */
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.('.btn, .card__stage, .card');
    if (!el || el.contains(e.relatedTarget)) return;
    const box = el.classList.contains('card') ? $('.card__stage', el) : el;
    if (!box) return;
    const r = box.getBoundingClientRect();
    box.style.setProperty('--mx', `${e.clientX - r.left}px`);
    box.style.setProperty('--my', `${e.clientY - r.top}px`);
  });

  /* Range: scroll drives the seam between products */
  const ranges = $$('[data-pin]');
  const shifts = $$('[data-shift]');
  if (motion && (ranges.length || shifts.length)) {
    let queued = false;
    const washes = new Map();
    if (Liquid) ranges.forEach((range) => {
      const stage = $('.range__stage', range);
      washes.set(range, $$('.scene', range).slice(1).map((scene) => {
        const l = new Liquid(stage, scene, { count: 13, amp: 0.055, rmax: 62, follow: 0.95, spread: 0.15, drift: 1.2, line: 0.4, near: 0.26 });
        l.want = 0; l.t0 = 0;
        l.tick = (t, dt) => {
          l.t0 += (l.want - l.t0) * Math.min(1, dt * 9);
          if (Math.abs(l.want - l.t0) < 0.002 && (l.want === 0 || l.want === 1)) { l.t0 = l.want; l.stop(l.want ? 'none' : 'inset(0 0 0 100%)'); return; }
          const pad = 190 * l.k;
          l.pos = l.W + pad - l.t0 * (l.W + pad * 2);
          l.level = Math.min(1, Math.sin(Math.PI * l.t0) * 2.4);
        };
        l.stop('inset(0 0 0 100%)');
        return l;
      }));
    });
    const clamp = (n) => Math.min(1, Math.max(0, n));
    const draw = () => {
      queued = false;
      const vh = innerHeight;
      ranges.forEach((range) => {
        const box = range.getBoundingClientRect();
        const scenes = $$('.scene', range);
        const n = scenes.length;
        const step = (box.height - vh) / Math.max(1, n - 1);
        const at = -box.top / step;
        let top = 0;
        const t = scenes.map((_, i) => (i === 0 ? 1 : clamp((at - (i - 1) - 0.25) / 0.6)));
        t.forEach((x, i) => { if (x >= 1) top = i; });
        scenes.forEach((s, i) => {
          s.style.setProperty('--t', t[i].toFixed(4));
          s.style.setProperty('--out', (t[i + 1] || 0).toFixed(4));
          s.classList.toggle('is-live', washes.size ? t[i] > 0 || i === 0 : t[i] > 0 && i >= top);
          const l = washes.get(range)?.[i - 1];
          if (l && l.want !== t[i]) { l.want = t[i]; s.classList.add('is-live'); l.start(); }
        });
      });
      shifts.forEach((el) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--shift', clamp((vh - r.top) / (vh + r.height)).toFixed(3));
      });
    };
    const ask = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', ask);
    draw();
    $$('[data-scene-link]').forEach((a) => a.addEventListener('focus', () => {
      if (!a.matches(':focus-visible')) return;
      const range = a.closest('[data-pin]');
      const i = $$('.scene', range).indexOf(a.closest('.scene'));
      const step = (range.offsetHeight - innerHeight) / Math.max(1, $$('.scene', range).length - 1);
      scrollTo({ top: range.getBoundingClientRect().top + scrollY + step * i });
    }));
  }

  /* Cart */
  const drawer = () => document.getElementById('cart-drawer');
  const sectionIds = () => $$('[data-cart-section]').map((el) => el.dataset.cartSection);
  const refresh = (sections) => {
    if (!sections) return;
    const active = document.activeElement?.closest?.('[data-line]')?.dataset.line;
    $$('[data-cart-section]').forEach((el) => {
      const html = sections[el.dataset.cartSection];
      if (!html) return;
      const fresh = $(`[data-cart-section="${el.dataset.cartSection}"]`, new DOMParser().parseFromString(html, 'text/html'));
      if (fresh) el.innerHTML = fresh.innerHTML;
    });
    const count = $('[data-count]')?.dataset.count || '0';
    $$('[data-cart-count]').forEach((el) => { el.textContent = count; el.hidden = count === '0'; });
    if (active) ($(`dialog[open] [data-line="${CSS.escape(active)}"] input`) || $('dialog[open] [data-close]'))?.focus();
  };
  const post = async (url, body) => {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ ...body, sections: sectionIds(), sections_url: location.pathname }) });
    const data = await res.json();
    if (!res.ok || data.status >= 400) throw new Error(data.description || data.message || strings.error);
    return data;
  };
  const add = async (items, btn) => {
    btn?.setAttribute('aria-busy', 'true');
    try {
      const data = await post(routes.add + '.js', { items });
      refresh(data.sections);
      say(strings.added);
      const d = drawer();
      if (d && !d.open) d.showModal();
    } catch (err) {
      const box = btn?.closest('form, [data-set]')?.querySelector('[data-error]');
      if (box) { box.textContent = err.message; box.hidden = false; } else alert(err.message);
    } finally { btn?.removeAttribute('aria-busy'); }
  };
  document.addEventListener('submit', (e) => {
    const form = e.target.closest('form[data-add]');
    if (!form) return;
    e.preventDefault();
    const err = $('[data-error]', form); if (err) err.hidden = true;
    const f = new FormData(form);
    add([{ id: Number(f.get('id')), quantity: Number(f.get('quantity') || 1) }], e.submitter || $('[type=submit]', form));
  });

  const change = async (line, quantity) => {
    const root = line.closest('[data-cart-section]');
    root.classList.add('is-loading');
    try { refresh((await post(routes.change + '.js', { id: line.dataset.line, quantity })).sections); }
    catch (err) { say(err.message); const i = $('input', line); if (i) i.value = i.defaultValue; }
    finally { root.classList.remove('is-loading'); }
  };
  document.addEventListener('click', (e) => {
    const step = e.target.closest('[data-step]');
    if (step) {
      const input = $('input', step.closest('.qty'));
      const next = Math.max(Number(input.min || 1), Number(input.value) + Number(step.dataset.step));
      input.value = next;
      const line = step.closest('[data-line]');
      if (line) change(line, next);
    }
    const rm = e.target.closest('[data-remove]');
    if (rm) { e.preventDefault(); change(rm.closest('[data-line]'), 0); }
  });
  document.addEventListener('change', (e) => {
    const line = e.target.closest?.('[data-line]');
    if (line && e.target.matches('input[type=number]')) change(line, Math.max(0, Number(e.target.value) || 0));
    if (e.target.matches?.('[data-autosubmit]')) e.target.form.submit();
  });

  /* Set builder */
  $$('[data-set]').forEach((set) => {
    const stage = $('[data-pick]', set), total = $('[data-total]', set), btn = $('[data-set-add]', set);
    const base = Number(set.dataset.basePrice);
    const fmt = (c) => set.dataset.format.replace('0,00', (c / 100).toFixed(2).replace('.', ',')).replace('0.00', (c / 100).toFixed(2));
    const wash = motion && Liquid ? new Liquid(stage, $('.set__layer--b', stage), { count: 18, amp: 0.07, rmax: 60, follow: 0.9, spread: 0.3, drift: 1.4, line: 0.4, near: 0.34 }) : null;
    let level = 0, goal = 0;
    if (wash) {
      wash.tick = (t, dt) => {
        level += Math.sign(goal - level) * Math.min(Math.abs(goal - level), dt / 1.5);
        if (level === goal) return wash.stop(goal ? 'none' : 'inset(0 0 0 100%)');
        const e = level < 0.5 ? 2 * level * level : 1 - 2 * (1 - level) ** 2, pad = 140 * wash.k;
        wash.pos = wash.W + pad - e * (wash.W + pad * 2);
        wash.level = Math.min(1, Math.sin(Math.PI * level) * 2.6);
      };
      wash.stop('inset(0 0 0 100%)');
    }
    const pick = () => {
      const r = $('input:checked', set);
      stage.dataset.pick = r.dataset.key;
      goal = r.dataset.key === 'enzyme' ? 1 : 0;
      if (wash && goal !== level) wash.start();
      total.textContent = fmt(base + Number(r.dataset.price));
    };
    set.addEventListener('change', pick);
    pick();
    btn.addEventListener('click', () => add([{ id: Number(set.dataset.baseId), quantity: 1 }, { id: Number($('input:checked', set).value), quantity: 1 }], btn));
  });

  /* Product page: variants, photos, buy bar */
  const pdp = $('[data-pdp]');
  if (pdp) {
    const media = $$('.pdp__media', pdp), thumbs = $$('.thumbs button', pdp);
    const show = (i) => { media.forEach((m, k) => m.classList.toggle('is-on', k === i)); thumbs.forEach((t, k) => t.setAttribute('aria-current', String(k === i))); };
    thumbs.forEach((t, i) => t.addEventListener('click', () => show(i)));
    show(0);
    const bar = $('[data-buybar]'), main = $('[data-main-add]', pdp);
    if (bar && main) {
      new IntersectionObserver(([x]) => bar.classList.toggle('is-on', !x.isIntersecting && x.boundingClientRect.top < 0)).observe(main);
      $('button', bar).addEventListener('click', () => main.click());
    }
    const variants = $('[data-variants]', pdp);
    if (variants) {
      const list = JSON.parse(variants.textContent);
      const selects = $$('[data-option]', pdp);
      selects.forEach((s) => s.addEventListener('change', async () => {
        const v = list.find((x) => x.options.every((o, i) => o === selects[i].value));
        main.disabled = !v?.available;
        if (!v) return;
        $('[name=id]', pdp).value = v.id;
        const url = new URL(location.href); url.searchParams.set('variant', v.id); history.replaceState({}, '', url);
        const doc = new DOMParser().parseFromString(await (await fetch(url)).text(), 'text/html');
        const price = $('.pdp__price', doc); if (price) $('.pdp__price', pdp).innerHTML = price.innerHTML;
      }));
    }
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-morph], .card__title a, .scene__link');
    const img = a && $('.cutout', a.closest('.card, .scene') || a);
    if (img) img.style.viewTransitionName = 'product';
  });

  /* Withdrawal notice: fill in, check, confirm, keep a copy */
  const wd = $('[data-withdrawal]');
  if (wd) {
    const one = $('[data-step-one]', wd), two = $('[data-step-two]', wd), list = $('[data-review]', wd);
    const fields = () => $$('[data-label]', one).map((i) => [i.dataset.label, i.value.trim() || (i.required ? '' : strings.whole)]);
    $('[data-next]', wd).addEventListener('click', () => {
      const bad = $$('input,textarea', one).find((i) => !i.checkValidity());
      if (bad) return bad.reportValidity();
      list.replaceChildren(...fields().map(([k, v]) => { const d = document.createElement('div'), t = document.createElement('dt'), x = document.createElement('dd'); t.textContent = k; x.textContent = v; d.append(t, x); return d; }));
      one.hidden = true; two.hidden = false; $('h2', two).focus();
    });
    $('[data-back]', wd).addEventListener('click', () => { two.hidden = true; one.hidden = false; $('input', one).focus(); });
    wd.addEventListener('submit', () => store.set('luxen-withdrawal', { fields: fields(), at: new Date().toISOString(), statement: wd.dataset.statement, title: wd.dataset.title }));
    one.hidden = false; two.hidden = true;
  }
  const receipt = $('[data-receipt]'), sent = store.get('luxen-withdrawal');
  if (receipt && sent && new URLSearchParams(location.search).get('contact_posted') === 'true') {
    const when = new Date(sent.at).toLocaleString(document.documentElement.lang, { dateStyle: 'long', timeStyle: 'medium' });
    const rows = [...sent.fields, [strings.submitted, when]];
    $('[data-review]', receipt).replaceChildren(...rows.map(([k, v]) => { const d = document.createElement('div'), t = document.createElement('dt'), x = document.createElement('dd'); t.textContent = k; x.textContent = v; d.append(t, x); return d; }));
    receipt.hidden = false; $$('[data-hide-on-receipt]').forEach((el) => { el.hidden = true; });
    $('[data-save]', receipt).addEventListener('click', () => {
      const text = [sent.title, '', sent.statement, '', ...rows.map(([k, v]) => `${k}: ${v}`)].join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' }));
      a.download = 'luxen-withdrawal.txt'; a.click(); URL.revokeObjectURL(a.href);
    });
    $('h1,h2', receipt).focus();
    store.del('luxen-withdrawal');
  }

  /* Cookie settings: shown when the Shopify privacy banner is active */
  $$('[data-cookies]').forEach((b) => b.addEventListener('click', () => window.privacyBanner?.showPreferences?.()));
  const reveal = () => { if (window.privacyBanner?.showPreferences) $$('[data-cookies]').forEach((b) => { b.closest('li').hidden = false; }); };
  addEventListener('load', () => { reveal(); setTimeout(reveal, 2500); });
})();
