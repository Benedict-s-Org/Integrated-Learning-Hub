import { letterCLower } from './c_lower';

export type {
    KeyPointKind,
    LetterBlueprint,
    LetterFamily,
    LetterKeyPoint,
    LetterStroke,
    StrokeDirection,
} from './types';
export { letterCLower };

export function getLetterBlueprint(id: string) {
    if (id === 'c_lower') return letterCLower;
    return null;
}
