// Offline PlayCanvas Script: WASD / Arrow Keys Player Controller
class PlayerController extends pc.Script {
    static scriptName = 'playerController';
    moveSpeed = 5.5;
    jumpSpeed = 6.5;
    gravity = 18;
    _velY = 0;
    _groundY = 0.5;

    initialize() {
        this._groundY = this.entity.getLocalPosition().y;
    }

    update(dt) {
        const kb = this.app.keyboard;
        if (!kb) return;

        let dx = 0;
        let dz = 0;
        if (kb.isPressed(pc.KEY_A) || kb.isPressed(pc.KEY_LEFT)) dx -= 1;
        if (kb.isPressed(pc.KEY_D) || kb.isPressed(pc.KEY_RIGHT)) dx += 1;
        if (kb.isPressed(pc.KEY_W) || kb.isPressed(pc.KEY_UP)) dz -= 1;
        if (kb.isPressed(pc.KEY_S) || kb.isPressed(pc.KEY_DOWN)) dz += 1;

        if (dx !== 0 || dz !== 0) {
            const len = Math.hypot(dx, dz);
            dx /= len;
            dz /= len;
            this.entity.translate(dx * this.moveSpeed * dt, 0, dz * this.moveSpeed * dt);
        }

        const pos = this.entity.getLocalPosition();
        if (kb.wasPressed(pc.KEY_SPACE) && Math.abs(pos.y - this._groundY) < 0.01) {
            this._velY = this.jumpSpeed;
        }

        this._velY -= this.gravity * dt;
        let nextY = pos.y + this._velY * dt;
        if (nextY <= this._groundY) {
            nextY = this._groundY;
            this._velY = 0;
        }
        this.entity.setLocalPosition(pos.x, nextY, pos.z);
    }
}

export default PlayerController;
