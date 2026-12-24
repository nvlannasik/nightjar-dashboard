import {
  Activity, Bell, BookOpenText, Box, Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, CircleExclamationPoint, CircleMinus, CircleUser, Clock, Copy, Cpu, Database, Download, Ellipsis, ExternalLink, FileText, GitBranch, GitCommitHorizontal, Globe, HardDrive, Hexagon, Inbox, KeyRound, Layers, LayoutGrid, ListFilter, LoaderCircle, Lock, LogOut, Maximize, Menu, MessageSquare, MessagesSquare, Minus, Monitor, Moon, Plug, Plus, RefreshCw, Search, Server, Share2, ShieldCheck, Sun, Sunrise, Target, Undo2, UserCog, Users, Wrench, X,
} from "lucide-react";
import { cx } from "../lib/cx";

// The names the design uses, each to its Lucide icon. Only these are imported, so only these are bundled.
const ICONS = {
  overview: LayoutGrid,
  incidents: Activity,
  postmortems: FileText,
  digests: Sunrise,
  hosts: Server,
  topology: Share2,
  cluster: Hexagon,
  memory: Database,
  conversations: MessagesSquare,
  context: BookOpenText,
  harness: ShieldCheck,
  benchmark: Target,
  people: Users,
  users: UserCog,
  account: CircleUser,
  checking: LoaderCircle,
  fixed: CircleCheck,
  cleared: Check,
  "no-fix": CircleMinus,
  failed: CircleExclamationPoint,
  deploy: GitCommitHorizontal,
  thread: MessageSquare,
  clock: Clock,
  search: Search,
  filter: ListFilter,
  close: X,
  back: ChevronLeft,
  next: ChevronRight,
  open: ChevronDown,
  external: ExternalLink,
  copy: Copy,
  refresh: RefreshCw,
  undo: Undo2,
  menu: Menu,
  more: Ellipsis,
  lock: Lock,
  light: Sun,
  dark: Moon,
  system: Monitor,
  "sign-out": LogOut,
  download: Download,
  plus: Plus,
  disk: HardDrive,
  cpu: Cpu,
  globe: Globe,
  box: Box,
  git: GitBranch,
  bell: Bell,
  key: KeyRound,
  wrench: Wrench,
  layers: Layers,
  plug: Plug,
  queue: Inbox,
  minus: Minus,
  maximize: Maximize,
  calendar: Calendar,
} as const;

export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

/**
 * An icon is drawn by the stylesheet: width, height and stroke come from `.nj-icon`, so Lucide's own
 * size and stroke attributes (24, 2) lose to it and `size` is only the `data-size` the CSS looks for.
 */
export function Icon({ name, size = 18, turn = false }: { name: IconName; size?: 15 | 18 | 22 | 30; turn?: boolean }) {
  const Glyph = ICONS[name];
  return <Glyph className={cx("nj-icon", turn && "nj-turn")} data-size={size === 18 ? undefined : size} aria-hidden="true" />;
}
