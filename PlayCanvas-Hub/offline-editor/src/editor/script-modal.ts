import { api } from './api';

const SCRIPT_TEMPLATES: Record<string, (className: string, scriptName: string) => string> = {
    blank: (cls, name) => `// PlayCanvas Offline Script
class ${cls} extends pc.Script {
    static scriptName = '${name}';

    initialize() {
        // Called once when the game starts
    }

    update(dt) {
        // Called every frame (dt = seconds since last frame)
    }
}

export default ${cls};
`,
    rotator: (cls, name) => `class ${cls} extends pc.Script {
    static scriptName = '${name}';
    speed = 60;

    update(dt) {
        this.entity.rotate(0, this.speed * dt, 0);
    }
}

export default ${cls};
`,
    wasd: (cls, name) => `class ${cls} extends pc.Script {
    static scriptName = '${name}';
    moveSpeed = 5;

    update(dt) {
        const kb = this.app.keyboard;
        if (!kb) return;
        let x = 0;
        let z = 0;
        if (kb.isPressed(pc.KEY_A)) x -= 1;
        if (kb.isPressed(pc.KEY_D)) x += 1;
        if (kb.isPressed(pc.KEY_W)) z -= 1;
        if (kb.isPressed(pc.KEY_S)) z += 1;
        if (x || z) {
            const len = Math.hypot(x, z);
            this.entity.translate((x / len) * this.moveSpeed * dt, 0, (z / len) * this.moveSpeed * dt);
        }
    }
}

export default ${cls};
`
};

export class ScriptEditorModal {
    private dialog: HTMLDialogElement;
    private titleEl: HTMLElement;
    private nameInput: HTMLInputElement;
    private templateRow: HTMLElement;
    private templateSelect: HTMLSelectElement;
    private editorEl: HTMLTextAreaElement;
    private statusEl: HTMLElement;
    private currentPath: string | null = null;
    private onSaved: (path: string) => void;

    constructor(onSaved: (path: string) => void) {
        this.onSaved = onSaved;
        this.dialog = document.createElement('dialog');
        this.dialog.className = 'editor-modal script-modal';
        this.dialog.innerHTML = `
            <div class="modal-head">
                <strong id="sm-title">Script Editor</strong>
                <div class="modal-head-actions">
                    <button type="button" class="btn-accent" id="sm-save">Save Script (Ctrl+S)</button>
                    <button type="button" id="sm-close">Close</button>
                </div>
            </div>
            <div class="modal-meta-row" id="sm-meta">
                <label>File Name <input id="sm-name" placeholder="my-script.js" /></label>
                <label id="sm-tpl-wrap">Template
                    <select id="sm-tpl">
                        <option value="blank">Blank Script</option>
                        <option value="rotator">Rotator</option>
                        <option value="wasd">WASD Movement</option>
                    </select>
                </label>
            </div>
            <textarea id="sm-code" spellcheck="false"></textarea>
            <div class="modal-foot">
                <span id="sm-status">Ready</span>
            </div>
        `;
        document.body.appendChild(this.dialog);

        this.titleEl = this.dialog.querySelector('#sm-title')!;
        this.nameInput = this.dialog.querySelector('#sm-name')!;
        this.templateRow = this.dialog.querySelector('#sm-tpl-wrap')!;
        this.templateSelect = this.dialog.querySelector('#sm-tpl')!;
        this.editorEl = this.dialog.querySelector('#sm-code')!;
        this.statusEl = this.dialog.querySelector('#sm-status')!;

        this.dialog.querySelector('#sm-close')!.addEventListener('click', () => this.dialog.close());
        this.dialog.querySelector('#sm-save')!.addEventListener('click', () => this.save());

        this.templateSelect.addEventListener('change', () => {
            if (!this.currentPath) {
                this.applyTemplate();
            }
        });

        this.nameInput.addEventListener('input', () => {
            if (!this.currentPath) {
                this.applyTemplate();
            }
        });

        this.editorEl.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                this.save();
                return;
            }
            if (e.key === 'Tab') {
                e.preventDefault();
                const start = this.editorEl.selectionStart;
                const end = this.editorEl.selectionEnd;
                this.editorEl.value = `${this.editorEl.value.slice(0, start)}    ${this.editorEl.value.slice(end)}`;
                this.editorEl.selectionStart = this.editorEl.selectionEnd = start + 4;
            }
        });
    }

    private applyTemplate() {
        const raw = this.nameInput.value.trim().replace(/\.m?js$/i, '') || 'custom-script';
        const parts = raw.split(/[^a-zA-Z0-9]+/).filter(Boolean);
        const cls = parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('') || 'CustomScript';
        const sName = cls.charAt(0).toLowerCase() + cls.slice(1);
        const tpl = SCRIPT_TEMPLATES[this.templateSelect.value] || SCRIPT_TEMPLATES.blank;
        this.editorEl.value = tpl(cls, sName);
    }

    async openExisting(scriptPath: string) {
        const res = await api.readScript(scriptPath);
        this.currentPath = res.path;
        this.titleEl.textContent = `Edit Script: ${res.path}`;
        this.nameInput.value = res.path;
        this.nameInput.disabled = true;
        this.templateRow.style.display = 'none';
        this.editorEl.value = res.content;
        this.statusEl.textContent = 'Loaded';
        if (!this.dialog.open) this.dialog.showModal();
        this.editorEl.focus();
    }

    openNew() {
        this.currentPath = null;
        this.titleEl.textContent = 'New Gameplay Script';
        this.nameInput.value = 'new-behavior.js';
        this.nameInput.disabled = false;
        this.templateRow.style.display = 'flex';
        this.templateSelect.value = 'blank';
        this.applyTemplate();
        this.statusEl.textContent = 'New script';
        if (!this.dialog.open) this.dialog.showModal();
        this.nameInput.focus();
    }

    private async save() {
        const targetPath = this.currentPath || this.nameInput.value.trim();
        if (!targetPath) {
            this.statusEl.textContent = 'Enter a file name first.';
            return;
        }
        this.statusEl.textContent = 'Saving...';
        try {
            const res = await api.saveScript(targetPath, this.editorEl.value);
            this.currentPath = res.path;
            this.nameInput.value = res.path;
            this.nameInput.disabled = true;
            this.templateRow.style.display = 'none';
            this.titleEl.textContent = `Edit Script: ${res.path}`;
            this.statusEl.textContent = `Saved ${res.path}`;
            this.onSaved(res.path);
        } catch (err) {
            this.statusEl.textContent = `Error: ${err instanceof Error ? err.message : String(err)}`;
        }
    }
}
