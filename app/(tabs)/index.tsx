import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import { ScreenContainer } from "@/components/screen-container";
import { trpc } from "@/lib/trpc";
import {
  formatLabels,
  formatOutput,
  getFileName,
  operationLabels,
  runDeterministicOperation,
  type OutputFormat,
  type TextOperation,
} from "@/lib/text-lab";

type Panel = "home" | "text" | "projects";
type ProjectMode = "blank" | "imported" | "brief";

type Project = {
  name: string;
  mode: ProjectMode;
  sourceName?: string;
  duration: string;
  updated: string;
};

const COLORS = {
  ink: "#101612",
  panel: "#18211B",
  panelElevated: "#202B23",
  panelMuted: "#26342A",
  lime: "#D6FF3F",
  limeSoft: "#B4D638",
  paper: "#F2F5EC",
  muted: "#A9B7AB",
  line: "#3B493D",
  amber: "#F8B84E",
  danger: "#F06E5D",
  cyan: "#69D9D0",
};

const operations: TextOperation[] = [
  "rewrite",
  "fix",
  "base64-decode",
  "base64-encode",
  "url-decode",
  "url-encode",
  "json-format",
  "rot13",
];

const outputFormats: OutputFormat[] = ["txt", "md", "json", "srt"];

const initialProjects: Project[] = [
  { name: "Untitled field cut", mode: "blank", duration: "00:00", updated: "Just now" },
  { name: "Brief → launch reel", mode: "brief", duration: "00:24", updated: "Yesterday" },
];

function SectionLabel({ children, right }: { children: string; right?: string }) {
  return (
    <View style={styles.sectionLabelRow}>
      <Text style={styles.sectionLabel}>[ {children.toUpperCase()} ]</Text>
      {right ? <Text style={styles.sectionLabelRight}>{right}</Text> : null}
    </View>
  );
}

function ActionButton({
  label,
  hint,
  onPress,
  tone = "primary",
  icon,
}: {
  label: string;
  hint?: string;
  onPress: () => void;
  tone?: "primary" | "secondary" | "quiet";
  icon?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionButton,
        tone === "primary" ? styles.actionPrimary : null,
        tone === "secondary" ? styles.actionSecondary : null,
        tone === "quiet" ? styles.actionQuiet : null,
        pressed ? styles.pressed : null,
      ]}
    >
      {icon ? <Text style={styles.actionIcon}>{icon}</Text> : null}
      <View style={styles.actionCopy}>
        <Text style={tone === "primary" ? styles.actionPrimaryText : styles.actionText}>{label}</Text>
        {hint ? <Text style={styles.actionHint}>{hint}</Text> : null}
      </View>
      <Text style={tone === "primary" ? styles.actionArrowDark : styles.actionArrow}>›</Text>
    </Pressable>
  );
}

function Chip({ label, active, onPress, warning }: { label: string; active: boolean; onPress: () => void; warning?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active ? styles.chipActive : null,
        warning && !active ? styles.chipWarning : null,
        pressed ? styles.pressed : null,
      ]}
    >
      <Text style={active ? styles.chipActiveText : styles.chipText}>{label}</Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const [panel, setPanel] = useState<Panel>("home");
  const [projects, setProjects] = useState<Project[]>(initialProjects);
  const [activeProject, setActiveProject] = useState<Project>(initialProjects[0]);
  const [brief, setBrief] = useState("");
  const [briefInputMode, setBriefInputMode] = useState<"TEXT" | "VOICE">("TEXT");
  const [textSource, setTextSource] = useState("");
  const [operation, setOperation] = useState<TextOperation>("rewrite");
  const [instruction, setInstruction] = useState("");
  const [outputFormat, setOutputFormat] = useState<OutputFormat>("txt");
  const [result, setResult] = useState("");
  const [resultSource, setResultSource] = useState<"local" | "ai" | "ready">("ready");
  const [fileName, setFileName] = useState(getFileName("rewrite", "txt"));
  const [history, setHistory] = useState<string[]>([]);
  const [status, setStatus] = useState("READY");
  const [isExporting, setIsExporting] = useState(false);

  const transformMutation = trpc.textLab.transform.useMutation({
    onSuccess: (data) => {
      setHistory((current) => (result ? [result, ...current].slice(0, 10) : current));
      setResult(data.output);
      setResultSource(data.source);
      setStatus(data.source === "ai" ? "AI READY" : "LOCAL READY");
    },
    onError: () => {
      const fallback = textSource.trim();
      setHistory((current) => (result ? [result, ...current].slice(0, 10) : current));
      setResult(fallback);
      setResultSource("local");
      setStatus("LOCAL FALLBACK");
    },
  });

  const formattedResult = useMemo(
    () => (result ? formatOutput(result, outputFormat) : ""),
    [result, outputFormat],
  );

  function startBlankProject() {
    const project: Project = {
      name: "Untitled field cut",
      mode: "blank",
      duration: "00:00",
      updated: "Just now",
    };
    setActiveProject(project);
    setProjects((current) => [project, ...current.filter((item) => item.name !== project.name)]);
    setPanel("home");
    setStatus("BLANK PROJECT READY");
  }

  function buildFromBrief() {
    if (!brief.trim()) {
      setStatus("ADD A BRIEF FIRST");
      return;
    }
    const project: Project = {
      name: brief.trim().slice(0, 28),
      mode: "brief",
      duration: "00:00",
      updated: "Just now",
    };
    setActiveProject(project);
    setProjects((current) => [project, ...current.filter((item) => item.name !== project.name)]);
    setStatus(briefInputMode === "VOICE" ? "VOICE BRIEF QUEUED" : "BRIEF QUEUED");
  }

  async function importVideo() {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ["video/*", "audio/*", "image/*"],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets[0]) return;
      const asset = picked.assets[0];
      const project: Project = {
        name: asset.name?.replace(/\.[^/.]+$/, "") || "Imported source",
        mode: "imported",
        sourceName: asset.name,
        duration: "SOURCE",
        updated: "Just now",
      };
      setActiveProject(project);
      setProjects((current) => [project, ...current.filter((item) => item.name !== project.name)]);
      setStatus("SOURCE IMPORTED");
    } catch {
      setStatus("IMPORT CANCELLED");
    }
  }

  function runTextOperation() {
    const source = textSource.trim();
    if (!source) {
      setStatus("INSERT SOURCE TEXT");
      return;
    }

    setStatus("WORKING…");
    if (operation === "rewrite" || operation === "fix") {
      transformMutation.mutate({ operation, source, instruction: instruction.trim() || undefined });
      return;
    }

    try {
      const transformed = runDeterministicOperation(operation, source);
      setHistory((current) => (result ? [result, ...current].slice(0, 10) : current));
      setResult(transformed);
      setResultSource("local");
      setStatus("LOCAL READY");
    } catch (error) {
      setResult(error instanceof Error ? error.message : "This input could not be decoded.");
      setResultSource("local");
      setStatus("CHECK INPUT");
    }
  }

  async function copyOutput() {
    if (!formattedResult) return;
    await Clipboard.setStringAsync(formattedResult);
    setStatus("COPIED TO CLIPBOARD");
  }

  async function exportOutput() {
    if (!formattedResult) {
      setStatus("RUN AN OPERATION FIRST");
      return;
    }
    setIsExporting(true);
    const safeName = fileName.trim() || getFileName(operation, outputFormat);
    try {
      if (Platform.OS === "web") {
        const blob = new Blob([formattedResult], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = safeName;
        anchor.click();
        URL.revokeObjectURL(url);
        setStatus("FILE DOWNLOADED");
      } else {
        const base = FileSystem.cacheDirectory;
        if (!base) throw new Error("Temporary storage is unavailable.");
        const uri = `${base}${safeName.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
        await FileSystem.writeAsStringAsync(uri, formattedResult, {
          encoding: FileSystem.EncodingType.UTF8,
        });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: "text/plain", dialogTitle: "Export VideoForge file" });
          setStatus("FILE READY TO SHARE");
        } else {
          setStatus("FILE SAVED TO CACHE");
        }
      }
    } catch (error) {
      Alert.alert("Export unavailable", error instanceof Error ? error.message : "Try copying the output instead.");
      setStatus("EXPORT FAILED");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <ScreenContainer containerClassName="bg-background" safeAreaClassName="bg-background">
      <View style={styles.appFrame}>
        <View style={styles.topBar}>
          <View style={styles.brandLockup}>
            <View style={styles.brandMark}><View style={styles.brandMarkCut} /></View>
            <View>
              <Text style={styles.brand}>VIDEOFORGE</Text>
              <Text style={styles.brandSub}>FIELD CREATOR / ANDROID 8+</Text>
            </View>
          </View>
          <View style={styles.statusPill}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>{status}</Text>
          </View>
        </View>

        <View style={styles.navRail}>
          {(["home", "text", "projects"] as Panel[]).map((item) => (
            <Pressable key={item} onPress={() => setPanel(item)} style={[styles.navItem, panel === item && styles.navItemActive]}>
              <Text style={panel === item ? styles.navItemTextActive : styles.navItemText}>{item === "home" ? "WORKSPACE" : item === "text" ? "TEXT LAB" : "PROJECTS"}</Text>
            </Pressable>
          ))}
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {panel === "home" ? (
            <View style={styles.contentColumn}>
              <View style={styles.heroBlock}>
                <Text style={styles.kicker}>WORK SURFACE / 01</Text>
                <Text style={styles.heroTitle}>Start with a brief.{"\n"}Leave with a cut.</Text>
                <Text style={styles.heroBody}>Build from nothing, bring in a source, then keep iterating on the same project with direct instructions.</Text>
              </View>

              <View style={styles.projectStrip}>
                <View>
                  <Text style={styles.miniLabel}>ACTIVE PROJECT</Text>
                  <Text style={styles.projectName}>{activeProject.name}</Text>
                </View>
                <Text style={styles.projectMeta}>{activeProject.mode.toUpperCase()} · {activeProject.duration}</Text>
              </View>

              <SectionLabel right="NO LOCK-IN">Create or load</SectionLabel>
              <ActionButton label="Start blank project" hint="Build the edit from zero" icon="＋" onPress={startBlankProject} />
              <ActionButton label="Build from a brief" hint="Type it or use your keyboard mic" icon="✦" onPress={buildFromBrief} tone="secondary" />
              <ActionButton label="Import a source" hint="Video, audio, or image from device" icon="↥" onPress={importVideo} tone="secondary" />

              <View style={styles.briefPanel}>
                <SectionLabel right={briefInputMode === "VOICE" ? "DICTATE" : "TYPE"}>Instruction input</SectionLabel>
                <View style={styles.modeRow}>
                  <Chip label="TEXT" active={briefInputMode === "TEXT"} onPress={() => setBriefInputMode("TEXT")} />
                  <Chip label="VOICE" active={briefInputMode === "VOICE"} onPress={() => setBriefInputMode("VOICE")} />
                  {briefInputMode === "VOICE" ? <Text style={styles.voiceHint}>Use the Android keyboard microphone</Text> : null}
                </View>
                <TextInput
                  value={brief}
                  onChangeText={setBrief}
                  placeholder={briefInputMode === "VOICE" ? "Tap the keyboard mic and dictate your video brief…" : "Example: cut a 30 second product demo with captions…"}
                  placeholderTextColor={COLORS.muted}
                  multiline
                  style={styles.briefInput}
                  textAlignVertical="top"
                  selectionColor={COLORS.lime}
                />
                <Pressable onPress={buildFromBrief} style={({ pressed }) => [styles.limeCta, pressed ? styles.pressed : null]}>
                  <Text style={styles.limeCtaText}>{briefInputMode === "VOICE" ? "QUEUE VOICE BRIEF" : "QUEUE VIDEO BRIEF"}</Text>
                  <Text style={styles.limeCtaArrow}>↗</Text>
                </Pressable>
              </View>

              <View style={styles.timelineCard}>
                <SectionLabel right="UNDO READY">Timeline / editable project model</SectionLabel>
                <View style={styles.previewFrame}>
                  <View style={styles.previewGrid} />
                  <View style={styles.previewPlay}><Text style={styles.previewPlayText}>▶</Text></View>
                  <Text style={styles.previewTimecode}>00:00:00:00</Text>
                  <Text style={styles.previewEmpty}>{activeProject.mode === "blank" ? "DROP MEDIA OR BUILD FROM BRIEF" : "SOURCE LOADED / READY TO EDIT"}</Text>
                </View>
                <View style={styles.timelineHeader}><Text style={styles.timelineHeaderText}>V1</Text><Text style={styles.timelineHeaderText}>A1</Text><Text style={styles.timelineHeaderText}>T1</Text></View>
                <View style={styles.track}><View style={[styles.trackClip, { width: activeProject.mode === "blank" ? "24%" : "58%" }]}><Text style={styles.trackClipText}>{activeProject.mode === "blank" ? "EMPTY" : "SOURCE"}</Text></View></View>
                <View style={styles.track}><View style={[styles.trackClip, styles.audioClip, { width: activeProject.mode === "blank" ? "18%" : "43%" }]}><Text style={styles.trackClipText}>AUDIO</Text></View></View>
                <View style={styles.track}><View style={[styles.trackClip, styles.textClip, { width: activeProject.mode === "blank" ? "12%" : "31%" }]}><Text style={styles.trackClipText}>TEXT</Text></View></View>
                <View style={styles.toolRow}>
                  {['TRIM', 'SPLIT', 'DUPLICATE', 'OVERLAY'].map((tool) => <Pressable key={tool} onPress={() => setStatus(`${tool} TOOL ARMED`)} style={styles.toolButton}><Text style={styles.toolButtonText}>{tool}</Text></Pressable>)}
                </View>
              </View>
            </View>
          ) : null}

          {panel === "text" ? (
            <View style={styles.contentColumn}>
              <View style={styles.heroBlock}>
                <Text style={styles.kicker}>UTILITY SURFACE / 02</Text>
                <Text style={styles.heroTitle}>Text in.{"\n"}Work-ready file out.</Text>
                <Text style={styles.heroBody}>Paste text, dictate into the field, rewrite or repair it, decode supported formats, and export the result without losing the source.</Text>
              </View>

              <View style={styles.labGrid}>
                <View style={styles.labSourcePanel}>
                  <SectionLabel right={`${textSource.length} CHARS`}>Insert field</SectionLabel>
                  <TextInput
                    value={textSource}
                    onChangeText={setTextSource}
                    multiline
                    placeholder="Paste text, encoded data, JSON, or a note…"
                    placeholderTextColor={COLORS.muted}
                    style={styles.sourceInput}
                    textAlignVertical="top"
                    selectionColor={COLORS.lime}
                  />
                  <View style={styles.sourceFooter}>
                    <Text style={styles.voiceHint}>For voice: tap the keyboard microphone in this field.</Text>
                    <Pressable onPress={() => setTextSource("")}><Text style={styles.clearText}>CLEAR</Text></Pressable>
                  </View>
                </View>

                <View style={styles.operationPanel}>
                  <SectionLabel right="CHOOSE ONE">Operation</SectionLabel>
                  <View style={styles.operationGrid}>
                    {operations.map((item) => <Chip key={item} label={operationLabels[item]} active={operation === item} onPress={() => { setOperation(item); setFileName(getFileName(item, outputFormat)); }} warning={item.includes("decode")} />)}
                  </View>
                  {(operation === "rewrite" || operation === "fix") ? (
                    <TextInput value={instruction} onChangeText={setInstruction} placeholder="Optional direction: make it shorter, formal, clearer…" placeholderTextColor={COLORS.muted} style={styles.instructionInput} selectionColor={COLORS.lime} />
                  ) : null}
                  <Pressable onPress={runTextOperation} style={({ pressed }) => [styles.limeCta, pressed ? styles.pressed : null]}>
                    {transformMutation.isPending ? <ActivityIndicator color={COLORS.ink} /> : <Text style={styles.limeCtaText}>RUN {operationLabels[operation].toUpperCase()}</Text>}
                    <Text style={styles.limeCtaArrow}>↗</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.outputPanel}>
                <SectionLabel right={resultSource === "ai" ? "AI TRANSFORM" : resultSource === "local" ? "LOCAL TRANSFORM" : "WAITING"}>Output page</SectionLabel>
                <TextInput value={formattedResult} onChangeText={setResult} multiline placeholder="Your transformed text will stay visible here before export…" placeholderTextColor={COLORS.muted} style={styles.outputInput} textAlignVertical="top" selectionColor={COLORS.lime} />
                <View style={styles.outputControls}>
                  <View style={styles.formatRow}>{outputFormats.map((format) => <Chip key={format} label={formatLabels[format]} active={outputFormat === format} onPress={() => { setOutputFormat(format); setFileName(getFileName(operation, format)); }} />)}</View>
                  <View style={styles.filenameRow}><Text style={styles.filenamePrefix}>FILE</Text><TextInput value={fileName} onChangeText={setFileName} style={styles.filenameInput} placeholderTextColor={COLORS.muted} /></View>
                </View>
                <View style={styles.outputActions}>
                  <Pressable onPress={copyOutput} style={({ pressed }) => [styles.secondaryCta, pressed ? styles.pressed : null]}><Text style={styles.secondaryCtaText}>COPY RESULT</Text></Pressable>
                  <Pressable onPress={exportOutput} style={({ pressed }) => [styles.exportCta, pressed ? styles.pressed : null]}><Text style={styles.exportCtaText}>{isExporting ? "EXPORTING…" : "GENERATE FILE"}</Text></Pressable>
                </View>
                <Text style={styles.disclaimer}>Decode supports identifiable formats. Unknown encryption still needs its algorithm and key.</Text>
              </View>

              {history.length > 0 ? (
                <View style={styles.historyPanel}>
                  <SectionLabel right={`${history.length} SAVED`}>Undo history</SectionLabel>
                  {history.map((entry, index) => <Pressable key={`${entry}-${index}`} onPress={() => { setResult(entry); setStatus("RESTORED FROM HISTORY"); }} style={styles.historyRow}><Text numberOfLines={1} style={styles.historyText}>{entry}</Text><Text style={styles.historyRestore}>RESTORE</Text></Pressable>)}
                </View>
              ) : null}
            </View>
          ) : null}

          {panel === "projects" ? (
            <View style={styles.contentColumn}>
              <View style={styles.heroBlock}>
                <Text style={styles.kicker}>PROJECT REGISTER / 03</Text>
                <Text style={styles.heroTitle}>Keep the source.{"\n"}Iterate the output.</Text>
                <Text style={styles.heroBody}>Every imported or generated project stays available as the active work surface for the next instruction.</Text>
              </View>
              <SectionLabel right={`${projects.length} ACTIVE`}>Recent projects</SectionLabel>
              {projects.map((project) => (
                <Pressable key={`${project.name}-${project.updated}`} onPress={() => { setActiveProject(project); setPanel("home"); setStatus("PROJECT LOADED"); }} style={({ pressed }) => [styles.projectCard, activeProject.name === project.name ? styles.projectCardActive : null, pressed ? styles.pressed : null]}>
                  <View style={styles.projectCardMarker} />
                  <View style={styles.projectCardCopy}><Text style={styles.projectCardName}>{project.name}</Text><Text style={styles.projectCardMeta}>{project.mode.toUpperCase()} · {project.duration} · {project.updated}</Text></View>
                  <Text style={styles.projectCardArrow}>›</Text>
                </Pressable>
              ))}
              <ActionButton label="Start another blank project" hint="No source required" onPress={startBlankProject} icon="＋" />
              <ActionButton label="Import another source" hint="Add video, audio, or image" onPress={importVideo} icon="↥" tone="secondary" />
            </View>
          ) : null}
        </ScrollView>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  appFrame: { flex: 1, backgroundColor: COLORS.ink },
  topBar: { minHeight: 78, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: COLORS.line },
  brandLockup: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: { width: 28, height: 28, borderWidth: 2, borderColor: COLORS.lime, justifyContent: "center", alignItems: "center" },
  brandMarkCut: { width: 13, height: 3, backgroundColor: COLORS.lime, transform: [{ rotate: "-45deg" }] },
  brand: { color: COLORS.paper, fontSize: 17, fontWeight: "900", letterSpacing: 1.5 },
  brandSub: { color: COLORS.muted, fontSize: 8, fontWeight: "700", letterSpacing: 1.2, marginTop: 2 },
  statusPill: { flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1, borderColor: COLORS.line, paddingHorizontal: 9, paddingVertical: 7 },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.lime },
  statusText: { color: COLORS.lime, fontSize: 9, fontWeight: "800", letterSpacing: 0.7 },
  navRail: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: COLORS.line, paddingHorizontal: 14 },
  navItem: { paddingVertical: 13, paddingHorizontal: 10, marginRight: 8, borderBottomWidth: 2, borderBottomColor: "transparent" },
  navItemActive: { borderBottomColor: COLORS.lime },
  navItemText: { color: COLORS.muted, fontSize: 10, fontWeight: "800", letterSpacing: 0.8 },
  navItemTextActive: { color: COLORS.lime, fontSize: 10, fontWeight: "800", letterSpacing: 0.8 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 25, paddingBottom: 42 },
  contentColumn: { width: "100%", maxWidth: 760, alignSelf: "center", gap: 14 },
  heroBlock: { paddingTop: 4, paddingBottom: 7 },
  kicker: { color: COLORS.lime, fontSize: 10, fontWeight: "900", letterSpacing: 1.7, marginBottom: 10 },
  heroTitle: { color: COLORS.paper, fontSize: 36, lineHeight: 39, fontWeight: "900", letterSpacing: -1 },
  heroBody: { color: COLORS.muted, fontSize: 14, lineHeight: 21, marginTop: 13, maxWidth: 560 },
  projectStrip: { backgroundColor: COLORS.panel, borderLeftWidth: 4, borderLeftColor: COLORS.lime, paddingHorizontal: 14, paddingVertical: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  miniLabel: { color: COLORS.muted, fontSize: 9, fontWeight: "800", letterSpacing: 1.1 },
  projectName: { color: COLORS.paper, fontSize: 15, fontWeight: "800", marginTop: 3 },
  projectMeta: { color: COLORS.lime, fontSize: 10, fontWeight: "800", letterSpacing: 0.6 },
  sectionLabelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  sectionLabel: { color: COLORS.limeSoft, fontSize: 10, fontWeight: "900", letterSpacing: 1.2 },
  sectionLabelRight: { color: COLORS.muted, fontSize: 9, fontWeight: "800", letterSpacing: 0.8 },
  actionButton: { flexDirection: "row", alignItems: "center", backgroundColor: COLORS.panel, borderWidth: 1, borderColor: COLORS.line, minHeight: 62, paddingHorizontal: 14, gap: 13 },
  actionPrimary: { backgroundColor: COLORS.lime, borderColor: COLORS.lime },
  actionSecondary: { backgroundColor: COLORS.panelElevated },
  actionQuiet: { backgroundColor: "transparent" },
  actionIcon: { color: COLORS.lime, fontSize: 22, width: 24, textAlign: "center" },
  actionCopy: { flex: 1 },
  actionText: { color: COLORS.paper, fontSize: 14, fontWeight: "800" },
  actionPrimaryText: { color: COLORS.ink, fontSize: 14, fontWeight: "900" },
  actionHint: { color: COLORS.muted, fontSize: 11, marginTop: 3 },
  actionArrow: { color: COLORS.lime, fontSize: 25, fontWeight: "300" },
  actionArrowDark: { color: COLORS.ink, fontSize: 25, fontWeight: "300" },
  pressed: { opacity: 0.72 },
  briefPanel: { backgroundColor: COLORS.panel, padding: 15, marginTop: 2 },
  modeRow: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 10 },
  voiceHint: { color: COLORS.muted, fontSize: 10, flex: 1, lineHeight: 14 },
  chip: { borderWidth: 1, borderColor: COLORS.line, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: COLORS.panelMuted },
  chipActive: { backgroundColor: COLORS.lime, borderColor: COLORS.lime },
  chipWarning: { borderColor: "#6B5529" },
  chipText: { color: COLORS.muted, fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  chipActiveText: { color: COLORS.ink, fontSize: 10, fontWeight: "900", letterSpacing: 0.5 },
  briefInput: { minHeight: 112, color: COLORS.paper, fontSize: 15, lineHeight: 21, borderWidth: 1, borderColor: COLORS.line, backgroundColor: COLORS.ink, padding: 12, marginBottom: 10 },
  limeCta: { minHeight: 46, backgroundColor: COLORS.lime, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  limeCtaText: { color: COLORS.ink, fontSize: 11, fontWeight: "900", letterSpacing: 0.8 },
  limeCtaArrow: { color: COLORS.ink, fontSize: 20 },
  timelineCard: { backgroundColor: COLORS.panel, padding: 15, marginTop: 2 },
  previewFrame: { minHeight: 182, backgroundColor: "#0B100D", borderWidth: 1, borderColor: COLORS.line, justifyContent: "center", alignItems: "center", position: "relative", overflow: "hidden" },
  previewGrid: { position: "absolute", inset: 0, opacity: 0.18, backgroundColor: "#1A2A1F" },
  previewPlay: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: COLORS.lime, alignItems: "center", justifyContent: "center" },
  previewPlayText: { color: COLORS.lime, fontSize: 17, marginLeft: 2 },
  previewTimecode: { position: "absolute", top: 10, left: 10, color: COLORS.lime, fontSize: 10, fontFamily: "monospace" },
  previewEmpty: { position: "absolute", bottom: 10, color: COLORS.muted, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  timelineHeader: { flexDirection: "row", gap: 12, paddingTop: 12, paddingBottom: 5 },
  timelineHeaderText: { width: 24, color: COLORS.muted, fontSize: 9, fontWeight: "900" },
  track: { height: 30, borderTopWidth: 1, borderTopColor: "#2B382E", paddingLeft: 36, paddingTop: 5 },
  trackClip: { height: 19, backgroundColor: COLORS.limeSoft, paddingHorizontal: 7, justifyContent: "center" },
  audioClip: { backgroundColor: COLORS.cyan },
  textClip: { backgroundColor: COLORS.amber },
  trackClipText: { color: COLORS.ink, fontSize: 8, fontWeight: "900", letterSpacing: 0.4 },
  toolRow: { flexDirection: "row", gap: 6, marginTop: 10, flexWrap: "wrap" },
  toolButton: { borderWidth: 1, borderColor: COLORS.line, paddingHorizontal: 10, paddingVertical: 7 },
  toolButtonText: { color: COLORS.muted, fontSize: 9, fontWeight: "900", letterSpacing: 0.5 },
  labGrid: { gap: 14 },
  labSourcePanel: { backgroundColor: COLORS.panel, padding: 15 },
  sourceInput: { minHeight: 180, color: COLORS.paper, fontSize: 15, lineHeight: 21, borderWidth: 1, borderColor: COLORS.line, backgroundColor: COLORS.ink, padding: 12 },
  sourceFooter: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 9 },
  clearText: { color: COLORS.lime, fontSize: 10, fontWeight: "900", letterSpacing: 0.8 },
  operationPanel: { backgroundColor: COLORS.panel, padding: 15 },
  operationGrid: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  instructionInput: { minHeight: 43, color: COLORS.paper, fontSize: 13, borderWidth: 1, borderColor: COLORS.line, backgroundColor: COLORS.ink, paddingHorizontal: 11, marginTop: 12 },
  outputPanel: { backgroundColor: COLORS.panel, padding: 15 },
  outputInput: { minHeight: 215, color: COLORS.paper, fontSize: 15, lineHeight: 21, borderWidth: 1, borderColor: COLORS.line, backgroundColor: COLORS.ink, padding: 12 },
  outputControls: { gap: 10, marginTop: 10 },
  formatRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  filenameRow: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: COLORS.line, backgroundColor: COLORS.ink },
  filenamePrefix: { color: COLORS.limeSoft, fontSize: 9, fontWeight: "900", paddingHorizontal: 10 },
  filenameInput: { flex: 1, color: COLORS.paper, fontSize: 12, paddingVertical: 10, paddingRight: 10, fontFamily: "monospace" },
  outputActions: { flexDirection: "row", gap: 8, marginTop: 11 },
  secondaryCta: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: COLORS.line, justifyContent: "center", alignItems: "center" },
  secondaryCtaText: { color: COLORS.paper, fontSize: 10, fontWeight: "900", letterSpacing: 0.6 },
  exportCta: { flex: 1, minHeight: 44, backgroundColor: COLORS.lime, justifyContent: "center", alignItems: "center" },
  exportCtaText: { color: COLORS.ink, fontSize: 10, fontWeight: "900", letterSpacing: 0.6 },
  disclaimer: { color: COLORS.muted, fontSize: 10, lineHeight: 15, marginTop: 11 },
  historyPanel: { backgroundColor: COLORS.panel, padding: 15 },
  historyRow: { flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: 1, borderTopColor: COLORS.line, paddingVertical: 11 },
  historyText: { flex: 1, color: COLORS.muted, fontSize: 11 },
  historyRestore: { color: COLORS.lime, fontSize: 9, fontWeight: "900" },
  projectCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: COLORS.panel, borderWidth: 1, borderColor: COLORS.line, padding: 14 },
  projectCardActive: { borderColor: COLORS.lime },
  projectCardMarker: { width: 5, height: 42, backgroundColor: COLORS.lime },
  projectCardCopy: { flex: 1 },
  projectCardName: { color: COLORS.paper, fontSize: 15, fontWeight: "800" },
  projectCardMeta: { color: COLORS.muted, fontSize: 10, marginTop: 5, letterSpacing: 0.5 },
  projectCardArrow: { color: COLORS.lime, fontSize: 26 },
});
