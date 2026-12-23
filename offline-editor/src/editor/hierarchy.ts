import { Button, Container, Label, TextInput, TreeView, TreeViewItem } from '@playcanvas/pcui';
import type { EntityData, PrimitiveShape, SceneData } from '../shared/scene-schema';

export type AddEntityKind = PrimitiveShape | 'directional-light' | 'point-light' | 'camera' | 'empty';

export interface HierarchyCallbacks {
    onSelect: (id: string | null) => void;
    onAddEntity: (kind: AddEntityKind) => void;
    onDeleteEntity: (id: string) => void;
    onDuplicateEntity: (id: string) => void;
    onRenameEntity: (id: string, name: string) => void;
    onReparentEntity: (id: string, newParentId: string | null) => void;
}

export class HierarchyPanel {
    readonly root: Container;
    private tree: TreeView;
    private searchInput: TextInput;
    private itemById = new Map<string, TreeViewItem>();
    private idByItem = new WeakMap<TreeViewItem, string>();
    private selectedId: string | null = null;
    private suppressEvents = false;
    private callbacks: HierarchyCallbacks;

    constructor(callbacks: HierarchyCallbacks) {
        this.callbacks = callbacks;

        this.root = new Container({ class: 'panel-col' });

        const header = new Container({ class: 'panel-header-bar' });
        header.append(new Label({ text: 'HIERARCHY', class: 'panel-heading' }));

        const addMenuWrap = new Container({ class: 'hierarchy-actions' });
        const addBtn = new Button({ text: '+ Entity', class: 'compact-btn' });
        const dupBtn = new Button({ text: 'Dup', class: 'compact-btn' });
        const delBtn = new Button({ text: 'Del', class: 'compact-btn-danger' });

        addMenuWrap.append(addBtn);
        addMenuWrap.append(dupBtn);
        addMenuWrap.append(delBtn);
        header.append(addMenuWrap);
        this.root.append(header);

        // Quick Add bar
        const quickAdd = new Container({ class: 'quick-add-bar' });
        const quickItems: { label: string; kind: AddEntityKind }[] = [
            { label: 'Box', kind: 'box' },
            { label: 'Sphere', kind: 'sphere' },
            { label: 'Plane', kind: 'plane' },
            { label: 'Cone', kind: 'cone' },
            { label: 'Cylinder', kind: 'cylinder' },
            { label: 'Light', kind: 'point-light' },
            { label: 'Camera', kind: 'camera' },
            { label: 'Empty', kind: 'empty' }
        ];
        for (const q of quickItems) {
            const btn = new Button({ text: `+ ${q.label}`, class: 'mini-chip-btn' });
            btn.on('click', () => this.callbacks.onAddEntity(q.kind));
            quickAdd.append(btn);
        }
        quickAdd.hidden = true;
        this.root.append(quickAdd);

        addBtn.on('click', () => {
            quickAdd.hidden = !quickAdd.hidden;
        });
        dupBtn.on('click', () => {
            if (this.selectedId) this.callbacks.onDuplicateEntity(this.selectedId);
        });
        delBtn.on('click', () => {
            if (this.selectedId) this.callbacks.onDeleteEntity(this.selectedId);
        });

        this.searchInput = new TextInput({
            placeholder: 'Filter entities...',
            keyChange: true,
            class: 'hierarchy-search'
        });
        this.searchInput.on('change', (val: string) => {
            this.tree.filter = val;
        });
        this.root.append(this.searchInput);

        this.tree = new TreeView({
            allowDrag: true,
            allowReordering: false,
            allowRenaming: true,
            class: 'hierarchy-tree',
            onReparent: (reparented) => {
                if (this.suppressEvents || !reparented.length) return;
                const entry = reparented[0];
                const id = this.idByItem.get(entry.item);
                if (!id) return;
                const newParentId =
                    entry.newParent instanceof TreeViewItem ? this.idByItem.get(entry.newParent) ?? null : null;
                this.callbacks.onReparentEntity(id, newParentId);
            }
        });

        this.tree.on('select', (item: TreeViewItem) => {
            if (this.suppressEvents) return;
            const id = this.idByItem.get(item) ?? null;
            this.selectedId = id;
            this.callbacks.onSelect(id);
        });

        this.tree.on('deselect', () => {
            if (this.suppressEvents) return;
            // Handled by select when switching items
        });

        this.tree.on('rename', (item: TreeViewItem, newName: string) => {
            if (this.suppressEvents) return;
            const id = this.idByItem.get(item);
            if (id && newName.trim()) {
                this.callbacks.onRenameEntity(id, newName.trim());
            }
        });

        this.root.append(this.tree);
    }

    render(scene: SceneData, selectedId: string | null) {
        this.suppressEvents = true;
        this.selectedId = selectedId;
        this.tree.clearTreeItems();
        this.itemById.clear();

        const makeIcon = (e: EntityData) => {
            if (e.components?.camera) return 'E212';
            if (e.components?.light) return 'E194';
            if (e.components?.render) return 'E200';
            return 'E188';
        };

        for (const e of scene.entities) {
            const item = new TreeViewItem({
                text: e.name,
                icon: makeIcon(e),
                open: true,
                selected: e.id === selectedId
            });
            this.itemById.set(e.id, item);
            this.idByItem.set(item, e.id);
        }

        for (const e of scene.entities) {
            const item = this.itemById.get(e.id)!;
            const parentItem = e.parentId ? this.itemById.get(e.parentId) : null;
            if (parentItem) {
                parentItem.append(item);
            } else {
                this.tree.append(item);
            }
        }

        this.suppressEvents = false;
    }

    select(id: string | null) {
        this.suppressEvents = true;
        this.selectedId = id;
        this.tree.deselect();
        if (id) {
            const item = this.itemById.get(id);
            if (item) {
                item.selected = true;
            }
        }
        this.suppressEvents = false;
    }
}
