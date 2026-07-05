"use client";

import {
  Heart, Wind, Thermometer, Droplet, Activity, Brain, Bug, FlaskConical, TestTube,
  Smile, Meh, Frown, Sprout, ClipboardList, Shuffle, House, Building2, Sparkles, Moon,
  Search, Clock, ShieldCheck, TriangleAlert, Target, Stethoscope, GitBranch, Film, Dna,
  CircleQuestionMark, CircleArrowUp, CircleArrowDown, Puzzle,
  type LucideProps,
} from "lucide-react";

const REGISTRY = {
  heart: Heart, wind: Wind, thermometer: Thermometer, droplet: Droplet, activity: Activity,
  brain: Brain, bug: Bug, flask: FlaskConical, testTube: TestTube,
  smile: Smile, meh: Meh, frown: Frown, sprout: Sprout, clipboard: ClipboardList, shuffle: Shuffle,
  house: House, building: Building2, sparkles: Sparkles, moon: Moon,
  search: Search, clock: Clock, shieldCheck: ShieldCheck, alertTriangle: TriangleAlert,
  target: Target, stethoscope: Stethoscope, branch: GitBranch, film: Film, dna: Dna,
  helpCircle: CircleQuestionMark, arrowUpCircle: CircleArrowUp, arrowDownCircle: CircleArrowDown,
  puzzle: Puzzle,
} as const;

export type IconName = keyof typeof REGISTRY;

/** Central icon registry — swap the mapping here rather than importing lucide
 *  icons ad hoc across the app, so the icon language stays consistent. */
export function Icon({ name, size = 18, strokeWidth = 2, ...rest }: { name: IconName } & LucideProps) {
  const Cmp = REGISTRY[name];
  return <Cmp size={size} strokeWidth={strokeWidth} {...rest} />;
}
