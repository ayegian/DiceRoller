import asyncio
import json
import random
import websockets
from gpiozero import Button, PWMOutputDevice, DigitalOutputDevice

# --- Pin definitions (BCM numbering) ---
BUTTON_PIN = 17   # Physical Pin 11 (other leg -> Pin 9 GND)
RPWM_PIN = 18     # Physical Pin 12 -> BTS7960 RPWM
LPWM_PIN = 19     # Physical Pin 35 -> BTS7960 LPWM
R_EN_PIN = 22     # Physical Pin 15 -> BTS7960 R_EN
L_EN_PIN = 23     # Physical Pin 16 -> BTS7960 L_EN

# --- Timing & power tuning ---
TEST_POWER = 0.5           # 0.0 to 1.0 (set to 0.0 to test LCD only without firing coil)
ROLL_SECONDS = 3.0         # In-progress die + magnet duration
PULSE_SECONDS = 0.35       # Polarity flip interval during the roll
RESULT_HOLD_SECONDS = 5.0  # Hold numbered die before returning to idle (None = hold until next press)
WS_HOST = "localhost"
WS_PORT = 8765

# --- Initialize hardware (all outputs start OFF) ---
button = Button(BUTTON_PIN, pull_up=True, bounce_time=0.05)
r_pwm = PWMOutputDevice(RPWM_PIN, initial_value=0, frequency=1000)
l_pwm = PWMOutputDevice(LPWM_PIN, initial_value=0, frequency=1000)
r_en = DigitalOutputDevice(R_EN_PIN, initial_value=False)
l_en = DigitalOutputDevice(L_EN_PIN, initial_value=False)

clients = set()
current_payload = {"state": "idle"}
is_rolling = False
idle_reset_task = None


def magnet_off():
    r_pwm.value = 0
    l_pwm.value = 0
    r_en.off()
    l_en.off()


async def broadcast(payload):
    global current_payload
    current_payload = payload
    msg = json.dumps(payload)
    print(f"LCD -> {msg}")
    if clients:
        await asyncio.gather(
            *(client.send(msg) for client in list(clients)),
            return_exceptions=True,
        )


async def ws_handler(websocket, *args):
    clients.add(websocket)
    print("LCD connected.")
    try:
        # Sync browser to the current state immediately on connect
        await websocket.send(json.dumps(current_payload))
        async for _ in websocket:
            pass
    finally:
        clients.discard(websocket)
        print("LCD disconnected.")


async def return_to_idle_later():
    try:
        await asyncio.sleep(RESULT_HOLD_SECONDS)
        if not is_rolling:
            await broadcast({"state": "idle"})
    except asyncio.CancelledError:
        pass


async def run_roll():
    global is_rolling, idle_reset_task
    is_rolling = True

    if idle_reset_task and not idle_reset_task.done():
        idle_reset_task.cancel()

    try:
        await broadcast({"state": "rolling", "duration": ROLL_SECONDS})

        r_en.on()
        l_en.on()
        loop = asyncio.get_running_loop()
        end_time = loop.time() + ROLL_SECONDS
        polarity_a = True

        while loop.time() < end_time:
            # Brief deadtime before flipping polarity
            r_pwm.value = 0
            l_pwm.value = 0
            await asyncio.sleep(0.05)

            remaining = end_time - loop.time()
            if remaining <= 0:
                break

            if polarity_a:
                r_pwm.value = TEST_POWER
            else:
                l_pwm.value = TEST_POWER

            polarity_a = not polarity_a
            await asyncio.sleep(min(PULSE_SECONDS, remaining))

        magnet_off()

        # Placeholder random d20 value until camera/CV hooks in
        rolled_value = random.randint(1, 20)
        await broadcast({"state": "result", "value": rolled_value})

        if RESULT_HOLD_SECONDS is not None:
            idle_reset_task = asyncio.create_task(return_to_idle_later())
    finally:
        magnet_off()
        is_rolling = False


def schedule_roll():
    if is_rolling:
        return
    asyncio.create_task(run_roll())


async def main():
    loop = asyncio.get_running_loop()
    # Bridge gpiozero's background thread safely into asyncio
    button.when_pressed = lambda: loop.call_soon_threadsafe(schedule_roll)

    async with websockets.serve(ws_handler, WS_HOST, WS_PORT):
        print(f"WebSocket listening on ws://{WS_HOST}:{WS_PORT}")
        print("State: IDLE. Press button for 3s roll -> numbered die. Ctrl+C to quit.")
        await asyncio.Future()


try:
    asyncio.run(main())
except KeyboardInterrupt:
    print("\nStopping test...")
finally:
    magnet_off()
    print("All outputs OFF.")