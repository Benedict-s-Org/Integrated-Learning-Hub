/** Track only the first active pointer; ignore extra fingers or a resting palm. */
export function shouldAcceptPointer(activePointerId: number | null, incomingPointerId: number): boolean {
    return activePointerId === null || activePointerId === incomingPointerId;
}
