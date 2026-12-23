// Offline PlayCanvas Script: Rotator
// Available globals in PlayCanvas Offline Editor runtime: pc
class Rotator extends pc.Script {
    static scriptName = 'rotator';
    speed = 75;
    bobSpeed = 2.5;
    bobHeight = 0.22;
    _baseY = 0;
    _elapsed = 0;

    initialize() {
        this._baseY = this.entity.getLocalPosition().y;
    }

    update(dt) {
        this._elapsed += dt;
        this.entity.rotate(0, this.speed * dt, 0);
        const pos = this.entity.getLocalPosition();
        this.entity.setLocalPosition(pos.x, this._baseY + Math.sin(this._elapsed * this.bobSpeed) * this.bobHeight, pos.z);
    }
}

export default Rotator;
