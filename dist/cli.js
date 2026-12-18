import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { CLI_VERSION } from "./constants.js";
import { getValidAccessToken, loginWithPkceLoopback } from "./auth/pkce.js";
import { clearTokens, loadTokens } from "./auth/tokenStore.js";
import { callMcpTool, pollJobUntilDone } from "./client/mcpClient.js";
import { confirmCharge, downloadAssetToPath, printResult } from "./utils/output.js";
const HELP_TEXT = `Peramas CLI v${CLI_VERSION} — Official MCP-First Creative AI CLI

Usage:
  peramas auth login [--port <n>] [--no-browser]
  peramas auth logout
  peramas auth status [--json]
  peramas balance [--json]
  peramas models [--modality image|video|audio] [--json]
  peramas creations [--modality image|video|audio] [--limit <n>] [--json]
  peramas image gen "<prompt>" [--model <id>] [--ratio 16:9] [--count 1] [--out <path>] [--yes] [--json]
  peramas image upscale --url <https> [--engine precision|creative] [--scale 2|4|8] [--wait] [--yes] [--json]
  peramas image relight --url <https> [--mode relight|style_transfer] [--prompt "<p>"] [--ref <https>] [--yes] [--json]
  peramas image remove-bg --url <https> [--out <path>] [--yes] [--json]
  peramas video gen "<prompt>" [--model <id>] [--ratio 16:9] [--duration 5|10] [--resolution 720p] [--wait] [--yes] [--json]
  peramas video status <recordId> [--modality video|image|audio|image_edit] [--json]
  peramas audio <tts|sfx|music> "<prompt>" [--seconds <n>] [--out <path>] [--yes] [--json]
  peramas stock search "<query>" [--type all|photo|vector|psd] [--limit <n>] [--json]
  peramas stock download <url> [--platform freepik|envato|magnific] [--yes] [--json]
`;
export async function runCli(rawArgs, deps = {}) {
    const { values, positionals } = parseArgs({
        args: rawArgs,
        allowPositionals: true,
        strict: false,
        options: {
            help: { type: "boolean", short: "h" },
            version: { type: "boolean", short: "v" },
            json: { type: "boolean" },
            yes: { type: "boolean", short: "y" },
            wait: { type: "boolean" },
            "no-browser": { type: "boolean" },
            port: { type: "string" },
            modality: { type: "string" },
            limit: { type: "string" },
            model: { type: "string" },
            ratio: { type: "string" },
            count: { type: "string" },
            url: { type: "string" },
            ref: { type: "string" },
            engine: { type: "string" },
            scale: { type: "string" },
            mode: { type: "string" },
            prompt: { type: "string" },
            duration: { type: "string" },
            resolution: { type: "string" },
            seconds: { type: "string" },
            type: { type: "string" },
            platform: { type: "string" },
            out: { type: "string" },
        },
    });
    if (values.version) {
        process.stdout.write(`${CLI_VERSION}\n`);
        return 0;
    }
    if (values.help || positionals.length === 0) {
        process.stdout.write(HELP_TEXT);
        return 0;
    }
    const asJson = Boolean(values.json);
    const autoYes = Boolean(values.yes);
    const getToken = deps.getAccessToken ?? getValidAccessToken;
    const invoke = deps.callTool ?? callMcpTool;
    const confirm = deps.confirm ?? confirmCharge;
    const [group, sub, arg3] = positionals;
    if (group === "auth") {
        if (sub === "login") {
            const tokens = await loginWithPkceLoopback({
                port: values.port ? Number(values.port) : undefined,
                noBrowser: Boolean(values["no-browser"]),
            });
            printResult({ status: "authenticated", expiresAt: new Date(tokens.expiresAt).toISOString() }, asJson);
            return 0;
        }
        if (sub === "logout") {
            await clearTokens();
            printResult({ status: "signed_out" }, asJson);
            return 0;
        }
        if (sub === "status") {
            const t = await loadTokens();
            printResult(t
                ? {
                    authenticated: true,
                    expiresAt: new Date(t.expiresAt).toISOString(),
                    expired: t.expiresAt <= Date.now(),
                }
                : { authenticated: false }, asJson);
            return 0;
        }
    }
    const accessToken = await getToken();
    if (group === "balance") {
        const res = await invoke({ toolName: "get_account_summary", args: {}, accessToken });
        printResult(res, asJson);
        return 0;
    }
    if (group === "models") {
        const args = {};
        if (values.modality)
            args.modality = values.modality;
        const res = await invoke({ toolName: "list_ai_capabilities", args, accessToken });
        printResult(res, asJson);
        return 0;
    }
    if (group === "creations") {
        const args = { modality: values.modality ?? "image" };
        if (values.limit)
            args.limit = Number(values.limit);
        const res = await invoke({ toolName: "list_my_creations", args, accessToken });
        printResult(res, asJson);
        return 0;
    }
    if (group === "image" && sub === "gen") {
        const prompt = arg3 ?? String(values.prompt ?? "");
        if (!prompt)
            throw new Error("Prompt is required for `peramas image gen`.");
        const modelId = String(values.model ?? "nano-banana-3");
        const aspectRatio = String(values.ratio ?? "16:9");
        const count = values.count ? Number(values.count) : 1;
        if (!(await confirm(`Generate ${count} image(s) with ${modelId}?`, autoYes)))
            return 1;
        const res = await invoke({
            toolName: "generate_image",
            args: {
                prompt,
                modelId,
                aspectRatio,
                count,
                idempotencyKey: randomUUID(),
                userConfirmed: true,
            },
            accessToken,
        });
        if (values.out && res.imageUrls?.[0]) {
            await downloadAssetToPath(res.imageUrls[0], String(values.out), "image.png");
        }
        printResult(res, asJson);
        return 0;
    }
    if (group === "image" && sub === "upscale") {
        const imageUrl = String(values.url ?? "");
        if (!imageUrl)
            throw new Error("--url is required for `peramas image upscale`.");
        const engine = String(values.engine ?? "precision");
        const scaleFactor = Number(values.scale ?? "2");
        if (!(await confirm(`Upscale image (${engine} ${scaleFactor}x)?`, autoYes)))
            return 1;
        const res = await invoke({
            toolName: "upscale_image",
            args: {
                imageUrl,
                engine,
                scaleFactor,
                idempotencyKey: randomUUID(),
                userConfirmed: true,
            },
            accessToken,
        });
        if (values.wait && res.status === "queued") {
            const done = await pollJobUntilDone({
                modality: "image_edit",
                recordId: res.jobId,
                accessToken,
            });
            printResult(done, asJson);
            return 0;
        }
        printResult(res, asJson);
        return 0;
    }
    if (group === "image" && sub === "relight") {
        const imageUrl = String(values.url ?? "");
        if (!imageUrl)
            throw new Error("--url is required for `peramas image relight`.");
        const mode = String(values.mode ?? "relight");
        if (!(await confirm(`Run Magnific ${mode} (5 credits)?`, autoYes)))
            return 1;
        const args = {
            mode,
            imageUrl,
            idempotencyKey: randomUUID(),
            userConfirmed: true,
        };
        if (values.prompt)
            args.prompt = String(values.prompt);
        if (values.ref)
            args.referenceImageUrl = String(values.ref);
        const res = await invoke({ toolName: "relight_or_style_transfer", args, accessToken });
        printResult(res, asJson);
        return 0;
    }
    if (group === "image" && sub === "remove-bg") {
        const imageUrl = String(values.url ?? "");
        if (!imageUrl)
            throw new Error("--url is required for `peramas image remove-bg`.");
        if (!(await confirm("Remove image background (1 credit)?", autoYes)))
            return 1;
        const res = await invoke({
            toolName: "remove_background",
            args: { imageUrl, idempotencyKey: randomUUID(), userConfirmed: true },
            accessToken,
        });
        if (values.out && res.assetUrl) {
            await downloadAssetToPath(res.assetUrl, String(values.out), "cutout.png");
        }
        printResult(res, asJson);
        return 0;
    }
    if (group === "video" && sub === "gen") {
        const prompt = arg3 ?? String(values.prompt ?? "");
        if (!prompt)
            throw new Error("Prompt is required for `peramas video gen`.");
        const modelId = String(values.model ?? "seedance_2_5");
        const durationSeconds = Number(values.duration ?? "5");
        if (!(await confirm(`Queue video with ${modelId} (${durationSeconds}s)?`, autoYes)))
            return 1;
        const res = await invoke({
            toolName: "generate_video",
            args: {
                prompt,
                modelId,
                aspectRatio: String(values.ratio ?? "16:9"),
                durationSeconds,
                ...(values.resolution ? { resolution: String(values.resolution) } : {}),
                idempotencyKey: randomUUID(),
                userConfirmed: true,
            },
            accessToken,
        });
        if (values.wait && res.jobId) {
            const done = await pollJobUntilDone({
                modality: "video",
                recordId: res.jobId,
                accessToken,
                onTick: (s, n) => process.stderr.write(`[${n}] video status: ${s}\n`),
            });
            printResult(done, asJson);
            return 0;
        }
        printResult(res, asJson);
        return 0;
    }
    if (group === "video" && sub === "status") {
        const recordId = arg3;
        if (!recordId)
            throw new Error("recordId is required for `peramas video status`.");
        const res = await invoke({
            toolName: "get_generation_status",
            args: { modality: String(values.modality ?? "video"), recordId },
            accessToken,
        });
        printResult(res, asJson);
        return 0;
    }
    if (group === "audio") {
        const workflow = sub === "sfx" ? "sound_effects" : sub === "music" ? "music" : "tts_dialogue";
        const prompt = arg3 ?? String(values.prompt ?? "");
        if (!prompt)
            throw new Error("Prompt is required for `peramas audio`.");
        if (!(await confirm(`Generate audio (${workflow})?`, autoYes)))
            return 1;
        const res = await invoke({
            toolName: "generate_audio",
            args: {
                workflow,
                prompt,
                ...(values.seconds ? { durationSeconds: Number(values.seconds) } : {}),
                idempotencyKey: randomUUID(),
                userConfirmed: true,
            },
            accessToken,
        });
        if (values.out && res.audioUrl) {
            await downloadAssetToPath(res.audioUrl, String(values.out), "audio.mp3");
        }
        printResult(res, asJson);
        return 0;
    }
    if (group === "stock" && sub === "search") {
        const query = arg3;
        if (!query)
            throw new Error("Query is required for `peramas stock search`.");
        const res = await invoke({
            toolName: "search_stock_assets",
            args: {
                query,
                contentType: String(values.type ?? "all"),
                limit: values.limit ? Number(values.limit) : 12,
            },
            accessToken,
        });
        printResult(res, asJson);
        return 0;
    }
    if (group === "stock" && sub === "download") {
        const sourceUrl = arg3 ?? String(values.url ?? "");
        if (!sourceUrl)
            throw new Error("URL is required for `peramas stock download`.");
        const platform = String(values.platform ??
            (sourceUrl.includes("envato")
                ? "envato"
                : sourceUrl.includes("magnific")
                    ? "magnific"
                    : "freepik"));
        if (!(await confirm(`Download stock asset from ${platform}?`, autoYes)))
            return 1;
        const res = await invoke({
            toolName: "download_stock_asset",
            args: { platform, sourceUrl, idempotencyKey: randomUUID(), userConfirmed: true },
            accessToken,
        });
        printResult(res, asJson);
        return 0;
    }
    process.stderr.write(`Unknown command: ${positionals.join(" ")}\n\n${HELP_TEXT}`);
    return 1;
}
