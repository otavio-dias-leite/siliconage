export interface InputState {
  moveX: number; // -1..1
  moveZ: number; // -1..1 (forward is -1 or +1 handled relative to camera)
  sprint: boolean;
  block: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  dodgePressed: boolean;
  lightAttackPressed: boolean;
  heavyAttackPressed: boolean;
  interactPressed: boolean;
  abilitySlotPressed: number | null; // 0..3
  itemSlotPressed: number | null; // 0..3
  mountTogglePressed: boolean;
  cameraDeltaX: number;
  cameraDeltaY: number;
  zoomDelta: number;
}

export class InputManager {
  private keysHeld = new Set<string>();
  private keysJustPressed = new Set<string>();
  private mouseButtons = new Set<number>();
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualActions = new Set<string>();
  private virtualBlock = false;

  private isDraggingCamera = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private camDx = 0;
  private camDy = 0;
  private wheelDelta = 0;

  // Input buffers (seconds)
  private jumpBuffer = 0;
  private attackBuffer = 0;
  private dodgeBuffer = 0;

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onVisBound: () => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;

  private targetEl: HTMLElement | null = null;
  public enabled = true;

  constructor() {
    this.onKeyDownBound = this.onKeyDown.bind(this);
    this.onKeyUpBound = this.onKeyUp.bind(this);
    this.onBlurBound = this.clearAll.bind(this);
    this.onVisBound = () => {
      if (document.hidden) this.clearAll();
    };
    this.onMouseDownBound = this.onMouseDown.bind(this);
    this.onMouseMoveBound = this.onMouseMove.bind(this);
    this.onMouseUpBound = this.onMouseUp.bind(this);
    this.onWheelBound = this.onWheel.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => {
      if (this.enabled) e.preventDefault();
    };
  }

  public attach(el: HTMLElement): void {
    this.targetEl = el;
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('visibilitychange', this.onVisBound);
    el.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    el.addEventListener('wheel', this.onWheelBound, { passive: true });
    el.addEventListener('contextmenu', this.onContextMenuBound);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('visibilitychange', this.onVisBound);
    if (this.targetEl) {
      this.targetEl.removeEventListener('mousedown', this.onMouseDownBound);
      this.targetEl.removeEventListener('wheel', this.onWheelBound);
      this.targetEl.removeEventListener('contextmenu', this.onContextMenuBound);
    }
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
  }

  public clearAll(): void {
    this.keysHeld.clear();
    this.keysJustPressed.clear();
    this.mouseButtons.clear();
    this.virtualActions.clear();
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualBlock = false;
    this.isDraggingCamera = false;
    this.camDx = 0;
    this.camDy = 0;
    this.jumpBuffer = 0;
    this.attackBuffer = 0;
    this.dodgeBuffer = 0;
  }

  public setVirtualJoystick(x: number, y: number): void {
    this.virtualMoveX = Math.max(-1, Math.min(1, x));
    this.virtualMoveY = Math.max(-1, Math.min(1, y));
  }

  public triggerVirtualAction(action: string): void {
    this.virtualActions.add(action);
    if (action === 'jump') this.jumpBuffer = 0.14;
    if (action === 'attack') this.attackBuffer = 0.14;
    if (action === 'dodge') this.dodgeBuffer = 0.14;
  }

  public setVirtualBlock(blocking: boolean): void {
    this.virtualBlock = blocking;
  }

  public addCameraOrbit(dx: number, dy: number): void {
    this.camDx += dx;
    this.camDy += dy;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (!this.enabled) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (!this.keysHeld.has(code)) {
      this.keysJustPressed.add(code);
      if (code === 'Space') this.jumpBuffer = 0.14;
      if (code === 'KeyJ') this.attackBuffer = 0.14;
      if (code === 'ShiftLeft' || code === 'ShiftRight') this.dodgeBuffer = 0.14;
    }
    this.keysHeld.add(code);
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keysHeld.delete(e.code);
  }

  private onMouseDown(e: MouseEvent): void {
    if (!this.enabled) return;
    this.mouseButtons.add(e.button);
    if (e.button === 0) {
      this.keysJustPressed.add('MouseLeft');
      this.attackBuffer = 0.14;
      this.isDraggingCamera = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else if (e.button === 2) {
      this.keysJustPressed.add('MouseRight');
      this.isDraggingCamera = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  }

  private onMouseMove(e: MouseEvent): void {
    if (!this.enabled) return;
    if (document.pointerLockElement === this.targetEl) {
      this.camDx += e.movementX;
      this.camDy += e.movementY;
    } else if (this.isDraggingCamera) {
      this.camDx += e.clientX - this.lastPointerX;
      this.camDy += e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  }

  private onMouseUp(e: MouseEvent): void {
    this.mouseButtons.delete(e.button);
    if (this.mouseButtons.size === 0) {
      this.isDraggingCamera = false;
    }
  }

  private onWheel(e: WheelEvent): void {
    if (!this.enabled) return;
    this.wheelDelta += Math.sign(e.deltaY);
  }

  public sample(dt: number): InputState {
    if (this.jumpBuffer > 0) this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.attackBuffer > 0) this.attackBuffer = Math.max(0, this.attackBuffer - dt);
    if (this.dodgeBuffer > 0) this.dodgeBuffer = Math.max(0, this.dodgeBuffer - dt);

    let moveX = this.virtualMoveX;
    let moveZ = this.virtualMoveY;

    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) moveX -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) moveX += 1;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) moveZ -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) moveZ += 1;

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    let abilitySlotPressed: number | null = null;
    if (this.keysJustPressed.has('KeyQ') || this.virtualActions.has('ability_0')) abilitySlotPressed = 0;
    else if (this.keysJustPressed.has('KeyX') || this.keysJustPressed.has('KeyC') || this.virtualActions.has('ability_1')) abilitySlotPressed = 1;
    else if (this.keysJustPressed.has('KeyE') || this.virtualActions.has('ability_2')) abilitySlotPressed = 2;
    else if (this.keysJustPressed.has('KeyR') || this.virtualActions.has('ability_3')) abilitySlotPressed = 3;

    // Also allow 'KeyZ' or clicking HUD buttons directly; note W is movement, so slot 2 (W in visual icon) also supports C/2/click while WASD moves!
    let itemSlotPressed: number | null = null;
    if (this.keysJustPressed.has('Digit1') || this.virtualActions.has('item_0')) itemSlotPressed = 0;
    else if (this.keysJustPressed.has('Digit2') || this.virtualActions.has('item_1')) itemSlotPressed = 1;
    else if (this.keysJustPressed.has('Digit3') || this.virtualActions.has('item_2')) itemSlotPressed = 2;
    else if (this.keysJustPressed.has('Digit4') || this.virtualActions.has('item_3')) itemSlotPressed = 3;

    const state: InputState = {
      moveX,
      moveZ,
      sprint: this.keysHeld.has('ControlLeft') || this.keysHeld.has('ShiftLeft') && Math.hypot(moveX, moveZ) > 0.2,
      block: this.keysHeld.has('KeyL') || this.mouseButtons.has(2) || this.virtualBlock,
      jumpPressed: this.keysJustPressed.has('Space') || this.virtualActions.has('jump') || this.jumpBuffer > 0,
      jumpHeld: this.keysHeld.has('Space'),
      dodgePressed: this.keysJustPressed.has('ShiftLeft') || this.keysJustPressed.has('ShiftRight') || this.virtualActions.has('dodge') || this.dodgeBuffer > 0,
      lightAttackPressed: this.keysJustPressed.has('KeyJ') || this.keysJustPressed.has('MouseLeft') || this.virtualActions.has('attack') || this.attackBuffer > 0,
      heavyAttackPressed: this.keysJustPressed.has('KeyK') || this.virtualActions.has('heavy'),
      interactPressed: this.keysJustPressed.has('KeyF') || this.virtualActions.has('interact'),
      abilitySlotPressed,
      itemSlotPressed,
      mountTogglePressed: this.keysJustPressed.has('KeyV') || this.virtualActions.has('mount'),
      cameraDeltaX: this.camDx,
      cameraDeltaY: this.camDy,
      zoomDelta: this.wheelDelta,
    };

    // Consume single-frame edges
    this.keysJustPressed.clear();
    this.virtualActions.clear();
    this.camDx = 0;
    this.camDy = 0;
    this.wheelDelta = 0;

    return state;
  }

  public consumeJumpBuffer(): void {
    this.jumpBuffer = 0;
  }

  public consumeAttackBuffer(): void {
    this.attackBuffer = 0;
  }

  public consumeDodgeBuffer(): void {
    this.dodgeBuffer = 0;
  }
}
