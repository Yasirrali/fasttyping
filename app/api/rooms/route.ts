import { NextRequest, NextResponse } from "next/server";

type Character = "ninja" | "robot" | "fox";
type TypingMode = "words" | "numbers";
type MultiplayerPhase = "waiting" | "countdown" | "racing" | "complete";
type MultiplayerPlayer = {
  id: string;
  name: string;
  character: Character;
  progress: number;
  wpm: number;
  score: number;
  accuracy: number;
  finished: boolean;
  lastTypedAt: number;
  joinedAt: number;
};
type MultiplayerChatMessage = {
  id: string;
  playerId: string;
  name: string;
  text: string;
  sentAt: number;
};
type MultiplayerRoom = {
  code: string;
  hostId: string;
  phase: MultiplayerPhase;
  paragraph: string;
  firstParagraph: string;
  mode: TypingMode;
  difficulty: "Easy" | "Medium" | "Hard";
  duration: number;
  targetScore: number;
  winnerId: string | null;
  startAt: number | null;
  players: MultiplayerPlayer[];
  messages: MultiplayerChatMessage[];
  updatedAt: number;
};

declare global {
  var typerushRooms: Map<string, MultiplayerRoom> | undefined;
  var typerushLastRoomPassages: Map<MultiplayerRoom["difficulty"], string> | undefined;
}

const rooms = (global.typerushRooms ??= new Map<string, MultiplayerRoom>());
const lastRoomPassages = (global.typerushLastRoomPassages ??= new Map());
const PARAGRAPHS: Record<MultiplayerRoom["difficulty"], string[]> = {
  Easy: [
    "The sun is warm and the sky is blue. A little fox runs through the green grass.",
    "Good things take time. Take a deep breath, find your rhythm, and enjoy the ride.",
    "A warm breeze moved through the garden. Birds sang from the fence while the morning sun lit every leaf.",
    "Mia packed a small bag, filled her water bottle, and set off along the quiet trail beside the river.",
    "The little red kite climbed above the rooftops. Its bright tail danced in the wind as children cheered below.",
    "After lunch, Sam watered the plants and opened the window. Fresh air drifted into the sunny room.",
    "A friendly dog waited by the gate, wagging its tail. Soon its family came home, and they walked to the park.",
    "On Saturday, we baked warm bread, picked ripe apples, and shared a picnic under the old maple tree.",
  ],
  Medium: [
    "Every great journey begins with a single step. Keep your focus, trust your pace, and enjoy the miles ahead.",
    "The best way to get better is to show up, try something new, and keep moving forward.",
    "At the edge of town, a narrow path followed the stream beneath tall trees. The water shimmered whenever sunlight reached through the branches.",
    "Nora kept a notebook of small discoveries: a new bakery, a shortcut through the square, and the neighbor who played piano at dusk.",
    "The train crossed open fields just after sunrise. In the window, distant hills seemed to drift slowly past the waking villages.",
    "When the library closed, Eli found a handwritten map tucked inside an old atlas. A penciled star marked the hill behind the museum.",
    "Clouds gathered over the harbor, so the crew secured the sails and checked every rope. By evening, the storm had passed safely offshore.",
    "The workshop was quiet except for the steady click of a clock. Jun tested the small wooden gears until they turned together without a sound.",
    "A lantern glowed in the cabin window while snow covered the road. Inside, friends traded stories and waited for the kettle to sing.",
  ],
  Hard: [
    "At 6:17 on a rainy Thursday, Mara found a brass key beneath the old station clock.",
    "The research team had one rule: measure twice, publish once, and always verify the data.",
    "Before dawn, the observatory recorded a faint pulse from beyond the ridge. It repeated every eleven seconds, too regular to be thunder and too quiet for an engine.",
    "The archivist unfolded the brittle chart beneath a lamp. Along its margin, someone had written: \"If the north stair is open, do not follow the music.\"",
    "At precisely 14:06, every display in the control room showed the same impossible reading. The engineers saved the logs, checked the sensors, and started again.",
    "A narrow bridge connected the two cliffs, swaying whenever the wind rose. Leena paused at its entrance, tightened her pack, and counted each careful step.",
    "The final envelope contained no letter, only a photograph dated thirty years in the future. On its back, a familiar hand had written, \"You made it.\"",
    "Although the forecast promised clear skies, the mountain guide packed extra rope, a compass, and two emergency blankets. Experience had taught her to trust preparation.",
    "The museum's oldest clock had stopped at midnight for generations. When it began ticking again, every visitor turned toward the locked gallery door.",
    "A message arrived without a sender or subject: \"The blueprints are correct; the measurements are not.\" Ravi compared the figures and noticed one missing decimal point.",
  ],
};

function generateNumberPassage(groups: number) {
  const lines: string[] = [];
  for (let group = 0; group < groups; group += 1) {
    for (let row = 0; row < 5; row += 1) {
      const whole = Math.floor(10 + Math.random() * 9990);
      const decimal = Math.floor(10 + Math.random() * 90);
      const value = `${whole}.${decimal}`;
      lines.push(value);
    }
  }
  return `${lines.join("\n")}\n`;
}

function code() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let value = "";
  for (let i = 0; i < 5; i += 1) value += alphabet[Math.floor(Math.random() * alphabet.length)];
  return value;
}

function chooseParagraph(difficulty: MultiplayerRoom["difficulty"], exclude?: string | string[]) {
  const excluded = Array.isArray(exclude) ? exclude : [exclude];
  const choices = PARAGRAPHS[difficulty].filter((paragraph) => !excluded.includes(paragraph));
  const available = choices.length ? choices : PARAGRAPHS[difficulty];
  return available[Math.floor(Math.random() * available.length)];
}

function shufflePassages(difficulty: MultiplayerRoom["difficulty"], first: string) {
  const remaining = PARAGRAPHS[difficulty].filter((paragraph) => paragraph !== first);
  for (let index = remaining.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [remaining[index], remaining[swapIndex]] = [remaining[swapIndex], remaining[index]];
  }
  return [first, ...remaining];
}

function buildRacePassage(difficulty: MultiplayerRoom["difficulty"], first: string) {
  const passages: string[] = [];
  let nextFirst = first;
  for (let cycle = 0; cycle < 4; cycle += 1) {
    const cyclePassages = shufflePassages(difficulty, nextFirst);
    passages.push(...cyclePassages);
    nextFirst = chooseParagraph(difficulty, [cyclePassages[cyclePassages.length - 1], cyclePassages[0]]);
  }
  return passages.join(" ");
}

function buildNumberPassage() {
  return generateNumberPassage(120);
}

function publicRoom(room: MultiplayerRoom) {
  return {
    ...room,
    players: [...room.players].sort((a, b) => (b.score - a.score) || (b.progress - a.progress) || (a.joinedAt - b.joinedAt)),
  };
}

function syncRoomPhase(room: MultiplayerRoom) {
  const now = Date.now();
  if (!Number.isInteger(room.targetScore)) room.targetScore = 100;
  if (typeof room.winnerId !== "string") room.winnerId = null;
  if (!Array.isArray(room.messages)) room.messages = [];
  if (room.phase === "countdown" && room.startAt !== null && now >= room.startAt) {
    room.phase = "racing";
    room.updatedAt = now;
  }
  if (room.phase === "racing" && room.startAt !== null && now >= room.startAt + room.duration * 1000) {
    room.phase = "complete";
    room.players = room.players.map((player) => ({ ...player, finished: true, lastTypedAt: 0 }));
    room.updatedAt = now;
  }
}

export async function GET(request: NextRequest) {
  const roomCode = request.nextUrl.searchParams.get("code")?.trim().toUpperCase();
  if (!roomCode) return NextResponse.json({ error: "Room code is required." }, { status: 400 });
  const room = rooms.get(roomCode);
  if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  syncRoomPhase(room);
  return NextResponse.json(publicRoom(room));
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as
    | { action: "create"; playerId: string; name: string; character: Character; difficulty: MultiplayerRoom["difficulty"]; mode: TypingMode }
    | { action: "join"; code: string; playerId: string; name: string; character: Character }
    | { action: "start"; code: string; playerId: string; difficulty: MultiplayerRoom["difficulty"]; mode: TypingMode; duration: number; targetScore: number }
    | { action: "update"; code: string; playerId: string; wpm: number; score: number; accuracy: number; finished: boolean }
    | { action: "chat"; code: string; playerId: string; text: string }
    | { action: "leave"; code: string; playerId: string }
    | null;

  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  if (body.action === "create") {
    if (!["Easy", "Medium", "Hard"].includes(body.difficulty)) {
      return NextResponse.json({ error: "Choose a valid difficulty." }, { status: 400 });
    }
    if (body.mode !== "words" && body.mode !== "numbers") {
      return NextResponse.json({ error: "Choose words or numbers mode." }, { status: 400 });
    }
    const firstParagraph = body.mode === "words" ? chooseParagraph(body.difficulty, lastRoomPassages.get(body.difficulty)) : "";
    if (body.mode === "words") lastRoomPassages.set(body.difficulty, firstParagraph);
    let roomCode = code();
    while (rooms.has(roomCode)) roomCode = code();
    const room: MultiplayerRoom = {
      code: roomCode,
      hostId: body.playerId,
      phase: "waiting",
      paragraph: body.mode === "numbers" ? buildNumberPassage() : buildRacePassage(body.difficulty, firstParagraph),
      firstParagraph,
      mode: body.mode,
      difficulty: body.difficulty,
      duration: 60,
      targetScore: 100,
      winnerId: null,
      startAt: null,
      players: [{ id: body.playerId, name: body.name.slice(0, 16) || "Racer", character: body.character, progress: 0, wpm: 0, score: 0, accuracy: 100, finished: false, lastTypedAt: 0, joinedAt: Date.now() }],
      messages: [],
      updatedAt: Date.now(),
    };
    rooms.set(roomCode, room);
    return NextResponse.json(publicRoom(room));
  }

  const roomCode = "code" in body ? body.code.trim().toUpperCase() : "";
  const room = rooms.get(roomCode);
  if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  syncRoomPhase(room);

  if (body.action === "join") {
    if (!room.players.some((player) => player.id === body.playerId)) {
      if (room.players.length >= 8) return NextResponse.json({ error: "This room is full." }, { status: 409 });
      room.players.push({ id: body.playerId, name: body.name.slice(0, 16) || "Racer", character: body.character, progress: 0, wpm: 0, score: 0, accuracy: 100, finished: false, lastTypedAt: 0, joinedAt: Date.now() });
    }
    if (!room.hostId) room.hostId = body.playerId;
    room.updatedAt = Date.now();
    return NextResponse.json(publicRoom(room));
  }

  if (body.action === "start") {
    if (room.hostId !== body.playerId) return NextResponse.json({ error: "Only the host can start the race." }, { status: 403 });
    if (room.phase !== "waiting" && room.phase !== "complete") {
      return NextResponse.json({ error: "The current race is still in progress." }, { status: 409 });
    }
    if (!["Easy", "Medium", "Hard"].includes(body.difficulty)) {
      return NextResponse.json({ error: "Choose a valid difficulty." }, { status: 400 });
    }
    if (body.mode !== "words" && body.mode !== "numbers") {
      return NextResponse.json({ error: "Choose words or numbers mode." }, { status: 400 });
    }
    if (![60, 120, 180].includes(body.duration)) {
      return NextResponse.json({ error: "Choose a race duration of 1, 2, or 3 minutes." }, { status: 400 });
    }
    if (!Number.isInteger(body.targetScore) || body.targetScore < 10 || body.targetScore > 500) {
      return NextResponse.json({ error: "Choose a finish target between 10 and 500." }, { status: 400 });
    }
    const difficultyChanged = room.difficulty !== body.difficulty;
    const modeChanged = room.mode !== body.mode;
    room.difficulty = body.difficulty;
    room.mode = body.mode;
    room.duration = body.duration;
    room.targetScore = body.targetScore;
    room.winnerId = null;
    if (body.mode === "numbers") {
      if (room.startAt !== null || modeChanged) {
        room.paragraph = buildNumberPassage();
        room.firstParagraph = "";
      }
    } else if (room.startAt !== null || difficultyChanged || modeChanged) {
      const firstParagraph = chooseParagraph(body.difficulty, room.firstParagraph);
      lastRoomPassages.set(body.difficulty, firstParagraph);
      room.firstParagraph = firstParagraph;
      room.paragraph = buildRacePassage(body.difficulty, firstParagraph);
    }
    room.phase = "countdown";
    room.startAt = Date.now() + 2500;
    room.players = room.players.map((player) => ({ ...player, progress: 0, wpm: 0, score: 0, accuracy: 100, finished: false, lastTypedAt: 0 }));
    room.updatedAt = Date.now();
    return NextResponse.json(publicRoom(room));
  }

  if (body.action === "update") {
    const player = room.players.find((entry) => entry.id === body.playerId);
    if (!player) return NextResponse.json({ error: "Player is not in this room." }, { status: 404 });
    if (room.phase === "complete" && (room.winnerId !== null || !body.finished)) return NextResponse.json(publicRoom(room));
    player.score = Math.max(0, Math.floor(body.score));
    player.progress = Math.min(100, Math.round((player.score / Math.max(1, room.targetScore)) * 100));
    player.wpm = Math.max(0, body.wpm);
    player.accuracy = Math.max(0, Math.min(100, body.accuracy));
    player.finished = player.finished || body.finished;
    player.lastTypedAt = player.finished ? 0 : Date.now();
    room.updatedAt = Date.now();
    if (room.phase === "racing" && player.score >= room.targetScore) {
      room.phase = "complete";
      room.winnerId = player.id;
      room.players = room.players.map((entry) => ({ ...entry, finished: true, lastTypedAt: 0 }));
    } else if (room.phase === "racing" && room.players.every((entry) => entry.finished) && room.players.length > 0) {
      room.phase = "complete";
    }
    return NextResponse.json(publicRoom(room));
  }

  if (body.action === "chat") {
    const player = room.players.find((entry) => entry.id === body.playerId);
    if (!player) return NextResponse.json({ error: "Player is not in this room." }, { status: 404 });
    if (typeof body.text !== "string") return NextResponse.json({ error: "Message must be text." }, { status: 400 });
    const text = body.text.trim();
    if (!text) return NextResponse.json({ error: "Message cannot be empty." }, { status: 400 });
    if (text.length > 280) return NextResponse.json({ error: "Messages must be 280 characters or fewer." }, { status: 400 });
    room.messages = [
      ...room.messages,
      { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, playerId: player.id, name: player.name, text, sentAt: Date.now() },
    ].slice(-100);
    room.updatedAt = Date.now();
    return NextResponse.json(publicRoom(room));
  }

  if (body.action === "leave") {
    room.players = room.players.filter((player) => player.id !== body.playerId);
    if (room.hostId === body.playerId) room.hostId = room.players[0]?.id ?? "";
    if (room.players.length === 0) {
      room.phase = "waiting";
      room.startAt = null;
      room.winnerId = null;
    }
    room.updatedAt = Date.now();
    return NextResponse.json(publicRoom(room));
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
