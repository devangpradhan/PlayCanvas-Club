import type { SceneData } from '../shared/scene-schema';

interface HistoryEntry {
    scene: string;
    selectedId: string | null;
}

export class SceneHistory {
    private undoStack: HistoryEntry[] = [];
    private redoStack: HistoryEntry[] = [];
    private maxEntries = 60;

    clear(initialScene: SceneData, selectedId: string | null) {
        this.undoStack = [{ scene: JSON.stringify(initialScene), selectedId }];
        this.redoStack = [];
    }

    push(scene: SceneData, selectedId: string | null) {
        const serialized = JSON.stringify(scene);
        const top = this.undoStack[this.undoStack.length - 1];
        if (top && top.scene === serialized) return;

        this.undoStack.push({ scene: serialized, selectedId });
        if (this.undoStack.length > this.maxEntries) {
            this.undoStack.shift();
        }
        this.redoStack = [];
    }

    canUndo(): boolean {
        return this.undoStack.length > 1;
    }

    canRedo(): boolean {
        return this.redoStack.length > 0;
    }

    undo(): { scene: SceneData; selectedId: string | null } | null {
        if (!this.canUndo()) return null;
        const current = this.undoStack.pop()!;
        this.redoStack.push(current);
        const prev = this.undoStack[this.undoStack.length - 1];
        return {
            scene: JSON.parse(prev.scene) as SceneData,
            selectedId: prev.selectedId
        };
    }

    redo(): { scene: SceneData; selectedId: string | null } | null {
        if (!this.canRedo()) return null;
        const next = this.redoStack.pop()!;
        this.undoStack.push(next);
        return {
            scene: JSON.parse(next.scene) as SceneData,
            selectedId: next.selectedId
        };
    }
}
