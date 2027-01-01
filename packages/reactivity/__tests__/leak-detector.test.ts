import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { signal } from '../src/signal';
import { effect } from '../src/effect';
import { flushSync } from '../src/scheduler';
import { createScope, onCleanup } from '../src/scope';
import { resetLeakReports, suppressLeakTracking } from '../src/leak-detector';

// @ts-expect-error - define __DEV__ for tests
globalThis.__DEV__ = true;

/** An element that stays when the effect ends. */
const inPage = () => document.body.appendChild(document.createElement('div'));

describe('leak-detector', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    resetLeakReports();
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
    document.body.textContent = '';
  });

  it('warns when an effect calls setTimeout without cleanup', () => {
    createScope(() => {
      effect(() => {
        setTimeout(() => {}, 10);
      });
    });

    const warnings = warnSpy.mock.calls.filter((c) =>
      String(c[0]).includes('Possible subscription leak'),
    );
    expect(warnings.length).toBe(1);
    expect(String(warnings[0][0])).toContain('setTimeout');
  });

  it('does not warn when the effect returns a cleanup', () => {
    createScope(() => {
      effect(() => {
        const id = setTimeout(() => {}, 10);
        return () => clearTimeout(id);
      });
    });

    const warnings = warnSpy.mock.calls.filter((c) =>
      String(c[0]).includes('Possible subscription leak'),
    );
    expect(warnings.length).toBe(0);
  });

  it('does not warn when onCleanup is called inside the effect', () => {
    createScope(() => {
      effect(() => {
        const id = setTimeout(() => {}, 10);
        onCleanup(() => clearTimeout(id));
      });
    });

    const warnings = warnSpy.mock.calls.filter((c) =>
      String(c[0]).includes('Possible subscription leak'),
    );
    expect(warnings.length).toBe(0);
  });

  it('warns when addEventListener is called without cleanup', () => {
    const el = inPage();
    createScope(() => {
      effect(() => {
        el.addEventListener('click', () => {});
      });
    });

    const warnings = warnSpy.mock.calls.filter((c) =>
      String(c[0]).includes('Possible subscription leak'),
    );
    expect(warnings.length).toBe(1);
    expect(String(warnings[0][0])).toContain('addEventListener');
  });

  it('does not warn for a listener on an element that the effect made', () => {
    createScope(() => {
      effect(() => {
        const el = document.createElement('button');
        el.addEventListener('click', () => {});
        document.body.appendChild(el);
      });
    });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('warns once an effect adds another listener to an element in the page', () => {
    const [count, setCount] = signal(0);
    const el = document.createElement('div');
    createScope(() => {
      effect(() => {
        count();
        el.addEventListener('click', () => {});
      });
    });
    expect(warnSpy).not.toHaveBeenCalled();
    document.body.appendChild(el);
    setCount(1);
    flushSync();
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  // Not `window`: in Vitest it has a method of its own, which the detector does not see.
  it.each([['document', () => document], ['html element', () => document.documentElement], ['body', () => document.body]])(
    'warns for a listener on the %s', (_name, target) => {
      createScope(() => {
        effect(() => { target().addEventListener('resize', () => {}); });
      });
      expect(warnSpy).toHaveBeenCalledTimes(1);
    },
  );

  it('deduplicates repeated warnings from the same effect', () => {
    const [count, setCount] = signal(0);

    createScope(() => {
      effect(() => {
        count(); // subscribe so re-runs happen
        setTimeout(() => {}, 10);
      });
    });

    for (const n of [1, 2, 3]) {
      setCount(n);
      flushSync();
    }

    const warnings = warnSpy.mock.calls.filter((c) =>
      String(c[0]).includes('Possible subscription leak'),
    );
    expect(warnings.length).toBe(1);
  });

  it('includes the effect label in the warning', () => {
    createScope(() => {
      effect(() => {
        setTimeout(() => {}, 10);
      }, 'my-leaky-effect');
    });

    const msg = String(
      warnSpy.mock.calls.find((c) =>
        String(c[0]).includes('Possible subscription leak'),
      )![0],
    );
    expect(msg).toContain('my-leaky-effect');
  });

  it('does not warn for effects with no subscriptions', () => {
    createScope(() => {
      effect(() => {
        const x = 1 + 1;
        void x;
      });
    });

    const warnings = warnSpy.mock.calls.filter((c) =>
      String(c[0]).includes('Possible subscription leak'),
    );
    expect(warnings.length).toBe(0);
  });

  it('does not warn for subscriptions made inside suppressLeakTracking', () => {
    const el = inPage();
    createScope(() => {
      effect(() => {
        suppressLeakTracking(() => {
          el.addEventListener('click', () => {});
          setTimeout(() => {}, 10);
          setInterval(() => {}, 10);
        });
      });
    });

    const warnings = warnSpy.mock.calls.filter((c) =>
      String(c[0]).includes('Possible subscription leak'),
    );
    expect(warnings.length).toBe(0);
  });

  it('still warns for unsuppressed subscriptions when others are suppressed', () => {
    const el = inPage();
    createScope(() => {
      effect(() => {
        suppressLeakTracking(() => {
          el.addEventListener('click', () => {});
        });
        // This one is not suppressed - should still trip the detector.
        el.addEventListener('keydown', () => {});
      });
    });

    const warnings = warnSpy.mock.calls.filter((c) =>
      String(c[0]).includes('Possible subscription leak'),
    );
    expect(warnings.length).toBe(1);
    expect(String(warnings[0][0])).toContain('1× addEventListener');
  });
});
