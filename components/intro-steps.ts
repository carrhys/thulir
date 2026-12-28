import type { SceneInput } from './plant3d/scene';

const YOU = '#e5316f', THEM = '#f7a81b';
const branches = (you: number, them: number): SceneInput['branches'] => [
  { memberId: 'a', colour: YOU, name: null, leaves: you },
  { memberId: 'b', colour: THEM, name: null, leaves: them },
];
const flower = (colours: string[], open: boolean) => ({ id: '1', memberId: 'a', colours, special: false, open });

/** A plant that has been well looked after: the promise on the first screen. */
export const GROWN: SceneInput = {
  stage: 'fresh', mood: 'cheerful', flowersShown: true, branches: branches(11, 9),
  blooms: [
    flower([YOU, THEM], true),
    { id: '2', memberId: 'b', colours: [THEM, YOU], special: true, open: true },
    { id: '3', memberId: 'a', colours: [YOU], special: false, open: false },
  ],
};

/** The introduction, one picture for each step. It follows the plant's real rules in lib/plant.ts. */
export const STEPS: SceneInput[] = [
  { stage: 'fresh', mood: 'hopeful', flowersShown: true, branches: branches(0, 0), blooms: [] },
  { stage: 'fresh', mood: 'cheerful', flowersShown: true, branches: branches(3, 0), blooms: [flower([YOU], false)] },
  { stage: 'fresh', mood: 'cheerful', flowersShown: true, branches: branches(3, 0), blooms: [flower([YOU, THEM], true)] },
  { stage: 'asleep', mood: 'sleepy', flowersShown: false, branches: branches(3, 0), blooms: [flower([YOU, THEM], true)] },
  GROWN,
];
