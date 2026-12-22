import type { Bean, Brew, BrewMethod, Recipe, Settings } from '@/data/types';

import { adviseNextBrew, applyChanges, type Advice } from './dial-in';
import { formatShortDate } from './format';
import { METHODS } from './methods';
import { bestBrew, brewsForBean, byNewest, isDialedIn } from './stats';

export interface DraftRecipe extends Recipe {
  brewer?: string;
}

export interface BrewDraft {
  beanId?: string;
  method: BrewMethod;
  recipe: DraftRecipe;
  /** Human explanation of where the starting numbers came from. */
  sourceLabel: string;
  /** A coach suggestion from the last brew that the user can apply with one tap. */
  pendingAdvice?: Advice;
  /** Your best brew of this bean and method, when it beat the last one: one tap to go back to it. */
  best?: Brew;
  /** Flavours from your last brew of this coffee: the same beans usually taste alike. */
  flavors?: string[];
}

function recipeOf(b: Brew): DraftRecipe {
  return {
    grind: b.grind,
    temp: b.temp,
    dose: b.dose,
    yield: b.yield,
    time: b.time,
    preinfusion: b.preinfusion,
    coldFlash: b.coldFlash,
    bloom: b.bloom,
    brewer: b.brewer,
    targetTime: b.targetTime,
  };
}

export function pickDefaultBean(beans: Bean[], brews: Brew[]): Bean | undefined {
  const shelf = beans.filter((b) => !b.isFinished);
  const last = [...brews].sort(byNewest).find((br) => shelf.some((b) => b.id === br.beanId));
  return shelf.find((b) => b.id === last?.beanId) ?? shelf[0];
}

export function pickDefaultMethod(brews: Brew[], beanId?: string): BrewMethod {
  const sorted = [...brews].sort(byNewest);
  return (sorted.find((b) => b.beanId === beanId) ?? sorted[0])?.method ?? 'espresso';
}

/** Same settings you'd dial in (time is how the shot ran, not a setting). */
function sameRecipe(a: Brew, b: Brew): boolean {
  return (
    a.grind === b.grind &&
    a.temp === b.temp &&
    a.dose === b.dose &&
    a.yield === b.yield &&
    a.brewer === b.brewer &&
    (a.preinfusion ?? 0) === (b.preinfusion ?? 0) &&
    (a.coldFlash ?? 0) === (b.coldFlash ?? 0) &&
    (a.bloom ?? 0) === (b.bloom ?? 0)
  );
}

export function bestRecipeLabel(best: Brew): string {
  return `Your best recipe · ${best.rating}★ · ${formatShortDate(new Date(best.createdAt))}`;
}

/**
 * Starting point for a new brew of a bean+method: your latest brew of it, since
 * dialing in is a chain of small changes, each from the one before. Your best
 * brew stays one tap away if it beat the latest, and so does the coach's advice.
 */
export function draftFor(
  bean: Bean | undefined,
  method: BrewMethod,
  brews: Brew[],
  settings: Settings,
): BrewDraft {
  const history = bean ? brewsForBean(brews, bean.id, method) : [];
  // Flavours belong to the coffee, whatever the method.
  const lastOfBean = bean ? brewsForBean(brews, bean.id)[0] : undefined;
  const flavors = [...(lastOfBean?.flavors ?? [])];

  const last = history[0];
  if (last) {
    const advice = adviseNextBrew(last, settings, bean);
    const best = bestBrew(history);
    return {
      beanId: bean?.id,
      method,
      recipe: recipeOf(last),
      sourceLabel: `Your last ${METHODS[method].label.toLowerCase()} · ${formatShortDate(new Date(last.createdAt))}`,
      pendingAdvice: advice.changes.length > 0 ? advice : undefined,
      best: best && best.rating > last.rating && isDialedIn(best) && !sameRecipe(best, last) ? best : undefined,
      flavors,
    };
  }

  const anyOfMethod = brews.filter((b) => b.method === method).sort(byNewest)[0];
  if (anyOfMethod) {
    return {
      beanId: bean?.id,
      method,
      recipe: { ...recipeOf(anyOfMethod) },
      sourceLabel: `First time with this bean. Starting from your last ${METHODS[method].label.toLowerCase()}.`,
      flavors,
    };
  }

  return {
    beanId: bean?.id,
    method,
    recipe: { ...METHODS[method].defaults, brewer: METHODS[method].brewers[0] },
    sourceLabel: `A classic ${METHODS[method].label.toLowerCase()} starting point`,
    flavors,
  };
}

/** Recipe when re-brewing from a specific brew, optionally with the coach's changes. */
export function draftFromBrew(source: Brew, settings: Settings, bean: Bean | undefined, apply: boolean): BrewDraft {
  if (apply) {
    const advice = adviseNextBrew(source, settings, bean);
    return {
      beanId: source.beanId,
      method: source.method,
      recipe: applyChanges(recipeOf(source), advice.changes),
      sourceLabel: `Coach: ${advice.title.toLowerCase()}`,
      flavors: [...source.flavors],
    };
  }
  return {
    beanId: source.beanId,
    method: source.method,
    recipe: recipeOf(source),
    sourceLabel: `Repeating ${formatShortDate(new Date(source.createdAt))}`,
    flavors: [...source.flavors],
  };
}
