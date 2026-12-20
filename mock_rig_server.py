import asyncio
import json
import random
import websockets

WS_HOST = "localhost"
WS_PORT = 8765
ROLL_SECONDS = 3.0
RESULT_HOLD_SECONDS = 5.0

clients = set()
current_payload = {"state": "idle"}
active_sequence_task = None


async def broadcast(payload):
    global current_payload
    current_payload = payload
    msg = json.dumps(payload)
    print(f"[SEND -> {len(clients)} client(s)] {msg}")
    if clients:
        await asyncio.gather(
            *(client.send(msg) for client in list(clients)),
            return_exceptions=True,
        )


async def ws_handler(websocket, *args):
    clients.add(websocket)
    print(f"\n[WS] Browser connected (total: {len(clients)}).")
    try:
        # Immediately sync newly loaded/refreshed browser to current state
        await websocket.send(json.dumps(current_payload))
        async for _ in websocket:
            pass
    except websockets.exceptions.ConnectionClosed:
        pass
    finally:
        clients.discard(websocket)
        print(f"\n[WS] Browser disconnected (total: {len(clients)}).")


def cancel_sequence():
    global active_sequence_task
    if active_sequence_task and not active_sequence_task.done():
        active_sequence_task.cancel()
        active_sequence_task = None


async def run_roll_sequence(forced_value=None):
    try:
        await broadcast({"state": "rolling", "duration": ROLL_SECONDS})
        await asyncio.sleep(ROLL_SECONDS)

        val = forced_value if forced_value is not None else random.randint(1, 20)
        await broadcast({"state": "result", "value": val})
        await asyncio.sleep(RESULT_HOLD_SECONDS)

        await broadcast({"state": "idle"})
    except asyncio.CancelledError:
        pass


def parse_optional_int(parts):
    if len(parts) < 2:
        return None
    try:
        return int(parts[1])
    except ValueError:
        print(f"Invalid number '{parts[1]}' — using a random 1–20 roll instead.")
        return None


async def command_loop():
    global active_sequence_task
    print("\nCommands:")
    print("  idle            -> show idle screen")
    print("  rolling         -> show in-progress die")
    print("  result [1-20]   -> show numbered die (random if omitted)")
    print("  roll [1-20]     -> full test: rolling (3s) -> result (5s) -> idle")
    print("  quit            -> stop server\n")

    while True:
        try:
            line = await asyncio.to_thread(input, "rig> ")
        except (EOFError, KeyboardInterrupt):
            break

        parts = line.strip().lower().split()
        if not parts:
            continue

        cmd = parts[0]

        if cmd in ("quit", "exit", "q"):
            cancel_sequence()
            break
        elif cmd == "idle":
            cancel_sequence()
            await broadcast({"state": "idle"})
        elif cmd == "rolling":
            cancel_sequence()
            await broadcast({"state": "rolling", "duration": ROLL_SECONDS})
        elif cmd == "result":
            cancel_sequence()
            val = parse_optional_int(parts)
            if val is None:
                val = random.randint(1, 20)
            await broadcast({"state": "result", "value": val})
        elif cmd == "roll":
            cancel_sequence()
            val = parse_optional_int(parts)
            active_sequence_task = asyncio.create_task(run_roll_sequence(val))
        else:
            print("Unknown command. Use: idle, rolling, result [n], roll [n], or quit.")


async def main():
    async with websockets.serve(ws_handler, WS_HOST, WS_PORT):
        print(f"Mock WebSocket server running on ws://{WS_HOST}:{WS_PORT}")
        await command_loop()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
    print("Mock server stopped.")