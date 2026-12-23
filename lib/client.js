window.__ModuleLoader__.load({
	id: "dsh-auto-memory",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		/** Derive a chain from one scope directory. Both sides must point to each other. */
		function buildMemoryHistory(records, name) {
			const byName = Map.groupBy(records, (record) => record.name);
			const anchor = byName.get(name);
			if (anchor === void 0) return {
				versions: [],
				issues: [{
					kind: "missing",
					name
				}]
			};
			if (anchor.length > 1) return {
				versions: [],
				issues: [{
					kind: "conflict",
					name
				}]
			};
			const anchorRecord = anchor[0];
			const previousLinks = Map.groupBy(records.filter((record) => record.supersededBy), (record) => record.supersededBy);
			const nextLinks = Map.groupBy(records.filter((record) => record.supersedes), (record) => record.supersedes);
			const issues = [];
			const seen = /* @__PURE__ */ new Set([name]);
			function neighbors(record, direction) {
				const pointer = direction === "next" ? record.supersededBy : record.supersedes;
				const claims = (direction === "next" ? nextLinks : previousLinks).get(record.name) ?? [];
				return [.../* @__PURE__ */ new Set([...claims.map((claim) => claim.name), ...pointer ? [pointer] : []])];
			}
			function walk(direction) {
				const traversed = [];
				let current = anchorRecord;
				while (true) {
					const related = neighbors(current, direction);
					const next = related[0];
					if (next === void 0) {
						if (direction === "next" && current.status === "superseded") issues.push({
							kind: "unconfirmed",
							name: current.name
						});
						break;
					}
					function stop(kind, recordName = current.name, refs = related) {
						issues.push({
							kind,
							name: recordName,
							related: refs.slice(0, 4)
						});
					}
					const versions = byName.get(next);
					if (related.length > 1 || (versions?.length ?? 0) > 1) {
						stop("conflict");
						break;
					}
					if (versions === void 0) {
						stop("missing");
						break;
					}
					if (seen.has(next)) {
						stop("cycle");
						break;
					}
					const neighbor = versions[0];
					const opposite = neighbors(neighbor, direction === "next" ? "previous" : "next");
					if (opposite.length > 1) {
						stop("conflict", neighbor.name, opposite);
						break;
					}
					const [before, after] = direction === "next" ? [current, neighbor] : [neighbor, current];
					if (before.status !== "superseded" || before.supersededBy !== after.name || after.supersedes !== before.name) {
						stop("unconfirmed");
						break;
					}
					if (seen.size >= 12) {
						stop("limit");
						break;
					}
					seen.add(next);
					traversed.push(neighbor);
					current = neighbor;
				}
				return traversed;
			}
			const versions = [
				...walk("previous").reverse(),
				anchorRecord,
				...walk("next")
			];
			const latest = issues.length === 0 && versions.length > 1 ? versions.at(-1).name : void 0;
			return {
				versions,
				issues,
				...latest === void 0 ? {} : { latest }
			};
		}
		function isMemoryTimestamp(value) {
			return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 864e13;
		}
		/** Accept an ISO timestamp with a known offset. Date.parse alone normalizes some invalid dates. */
		function parseMemoryInstant(value) {
			if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:[0-5]\d)$/.test(value) || value.endsWith("-00:00")) return void 0;
			const day = value.slice(0, 10);
			const midnight = /* @__PURE__ */ new Date(day + "T00:00:00Z");
			if (Number.isNaN(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== day) return void 0;
			const instant = Date.parse(value);
			return isMemoryTimestamp(instant) ? instant : void 0;
		}
		/** Resolve from explicit validity metadata only. An unknown successor blocks claims about the prior interval. */
		function resolveMemoryAt(history, at, now = Date.now()) {
			if (!isMemoryTimestamp(at) || at > now) return { state: "invalid-time" };
			if (history.issues.length > 0 || history.versions.length === 0) return { state: "incomplete-history" };
			let previous = 0;
			let selected = -1;
			for (const [index, version] of history.versions.entries()) {
				const from = version.validFrom;
				if (from === void 0) continue;
				if (!isMemoryTimestamp(from) || from <= previous || version.validUntil !== void 0 && (!isMemoryTimestamp(version.validUntil) || version.validUntil <= from)) return { state: "conflicting-dates" };
				previous = from;
				if (from <= at) selected = index;
			}
			if (selected === -1) return { state: history.versions[0].validFrom === void 0 ? "unconfirmed-time" : "outside-interval" };
			const version = history.versions[selected];
			const next = history.versions[selected + 1];
			if (next !== void 0 && next.validFrom === void 0) return { state: "unconfirmed-time" };
			const until = Math.min(version.validUntil ?? Infinity, next?.validFrom ?? Infinity);
			if (until <= at) return { state: "outside-interval" };
			if (version.status === "disputed") return { state: "disputed" };
			return {
				state: "available",
				version,
				from: version.validFrom,
				...Number.isFinite(until) ? { until } : {}
			};
		}
		// src/client/panel-model.tsx
		const memoryTypes = {
			user: "kindUser",
			feedback: "kindFeedback",
			project: "kindProject",
			reference: "kindReference"
		};
		const memoryStatuses = {
			candidate: "statusCandidate",
			verified: "statusVerified",
			disputed: "statusDisputed",
			superseded: "statusSuperseded",
			expired: "expiredBadge",
			disabled: "mutedShort",
			stale: "staleShort",
			active: "activeState"
		};
		function memoryTypeLabel(type, t) {
			const label = Object.hasOwn(memoryTypes, type) ? memoryTypes[type] : void 0;
			return label === void 0 ? type : t(label);
		}
		function memoryStatus(memory) {
			if (memory.disabled) return "disabled";
			if (memory.expired) return "expired";
			if (memory.stale) return "stale";
			return "active";
		}
		function matchesStatus(memory, status) {
			if (status === "disabled" || status === "expired" || status === "stale") return memory[status];
			return status === "all" || memory.status === status || memoryStatus(memory) === status;
		}
		function MemoryStatus({ memory, t, includeTrust }) {
			const primary = memoryStatus(memory);
			return [primary].map((state) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "dam-state",
				"data-state": state,
				children: t(memoryStatuses[state])
			}, state));
		}
		/** 标识由作用域目录与文件名共同决定，避免同名记录串到另一个工作区。 */
		function entryKey(group, name) {
			return encodeURIComponent(JSON.stringify([group.key, name]));
		}
		function entryTitle(memory) {
			return memory.title?.trim() || memory.name;
		}
		function formatBytes(bytes) {
			return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
		}
		function workspaceName(cwd) {
			return cwd.split(/[\\/]/).filter(Boolean).at(-1) ?? cwd;
		}
		function groupName(group, cwd, t) {
			if (group.scope === "user") return t("userScopeShort");
			if (group.current && cwd) return workspaceName(cwd);
			const label = group.slug.replace(/~p2~[a-f0-9]{64}--$/i, "--").replace(/^--|--$/g, "");
			const short = label.length > 40 ? `…${label.slice(-39)}` : label;
			return group.legacy ? t("legacyProjectName", { name: short }) : short;
		}
		function formatDate(ms) {
			return new Intl.DateTimeFormat(void 0, {
				dateStyle: "medium",
				timeStyle: "short"
			}).format(ms);
		}
		function localDateTimeValue(ms) {
			if (ms === void 0) return "";
			const wallTime = /* @__PURE__ */ new Date(ms - new Date(ms).getTimezoneOffset() * 6e4);
			return Number.isNaN(wallTime.getTime()) ? "" : wallTime.toISOString().slice(0, -1);
		}
		function parseLocalDateTime(value) {
			const wallTime = parseMemoryInstant(value + "Z");
			if (wallTime === void 0) return void 0;
			const selected = new Date(value).getTime();
			const day = 864e5;
			const matching = [...new Set([
				selected - day,
				selected,
				selected + day
			].map((time) => wallTime + new Date(time).getTimezoneOffset() * 6e4))].filter((time) => time - new Date(time).getTimezoneOffset() * 6e4 === wallTime);
			return matching.length === 1 && matching[0] === selected ? selected : void 0;
		}
		const icons = {
			search: ["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z", "m21 21-4.3-4.3"],
			refresh: ["M21 12a9 9 0 1 1-2.6-6.4", "M21 3v6h-6"],
			download: [
				"M12 3v12",
				"m7 10 5 5 5-5",
				"M4 21h16"
			],
			upload: [
				"M12 21V9",
				"m7 14 5-5 5 5",
				"M4 3h16"
			],
			chevron: ["m9 6 6 6-6 6"],
			back: ["M20 12H4", "m11 5-7 7 7 7"],
			close: ["M6 6l12 12", "M18 6 6 18"],
			user: ["M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"],
			folder: ["M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"],
			pin: ["M12 17v5", "M9 3h6l-1 7 2 4H8l2-4-1-7Z"],
			check: ["m5 12 4 4L19 6"],
			edit: ["M12 20h9", "M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"]
		};
		function Icon({ name, size = 16 }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				width: size,
				height: size,
				viewBox: "0 0 24 24",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.7",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": "true",
				focusable: "false",
				children: icons[name].map((path) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: path }, path))
			});
		}
		// src/client/ClaudeImport.tsx
		const fileKey = (slug, file) => `${slug}\u0000${file}`;
		const canSelect = (file) => file.state !== "modified" && file.state !== "conflict";
		function ClaudeImport({ t, scan, apply, reload, onClose }) {
			const [state, setState] = (0, react.useState)({ phase: "loading" });
			const dialogRef = (0, react.useRef)(null);
			const scanRef = (0, react.useRef)(scan);
			(0, react.useEffect)(() => {
				const originalFocus = document.activeElement;
				const dialog = dialogRef.current;
				dialog?.showModal();
				let canceled = false;
				scanRef.current().then((result) => {
					if (canceled) return;
					if (!result.found || result.projects.length === 0) {
						setState({ phase: "empty" });
						return;
					}
					const selected = Object.fromEntries(result.projects.flatMap((project) => project.files.map((file) => [fileKey(project.slug, file.file), true])));
					setState({
						phase: "select",
						projects: result.projects,
						selected,
						allToUser: false
					});
				}).catch(() => {
					if (!canceled) setState({ phase: "scanFailed" });
				});
				return () => {
					canceled = true;
					dialog?.close();
					if (originalFocus instanceof HTMLElement && originalFocus.isConnected) originalFocus.focus();
				};
			}, []);
			const items = [];
			const revoke = [];
			if (state.phase === "select") for (const project of state.projects) for (const file of project.files) {
				const selected = state.selected[fileKey(project.slug, file.file)] === true;
				if (selected && file.state === "pending") items.push({
					slug: project.slug,
					file: file.file
				});
				if (!selected && (file.state === "imported" || file.state === "legacy")) revoke.push({
					slug: project.slug,
					file: file.file
				});
			}
			const run = async () => {
				if (state.phase !== "select" || items.length + revoke.length === 0) return;
				setState({ phase: "applying" });
				try {
					const response = await apply({
						items,
						revoke,
						allToUser: state.allToUser
					});
					if (!response.ok) throw new Error(String(response.status));
					const { imported, skipped, failed, revoked, keptModified, revokeMissing } = await response.json();
					await reload();
					const kept = keptModified + revokeMissing;
					setState({
						phase: "done",
						summary: t("importDone", {
							n: imported,
							s: skipped,
							f: failed,
							r: revoked
						}) + (kept > 0 ? ` ${t("importKeptNote", { k: kept })}` : "")
					});
				} catch {
					await reload();
					setState({ phase: "applyFailed" });
				}
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dialog", {
				ref: dialogRef,
				className: "dam-dialog",
				"aria-labelledby": "dam-import-title",
				onCancel: (event) => {
					event.preventDefault();
					if (state.phase !== "applying") onClose();
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
						className: "dam-dialog-head",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
							id: "dam-import-title",
							children: t("importTitle")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dam-icon-btn",
							"aria-label": t("cancel"),
							disabled: state.phase === "applying",
							onClick: onClose,
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, { name: "close" })
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dam-dialog-body",
						children: [
							state.phase === "loading" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								role: "status",
								children: t("loading")
							}),
							state.phase === "empty" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("importEmpty") }),
							state.phase === "scanFailed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								role: "alert",
								children: t("importScanFailed")
							}),
							state.phase === "applyFailed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								role: "alert",
								children: t("importRunFailed")
							}),
							state.phase === "applying" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								role: "status",
								children: t("importApplying")
							}),
							state.phase === "done" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								role: "status",
								children: state.summary
							}),
							state.phase === "select" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "dam-import-list",
									children: state.projects.map((project) => {
										const selectable = project.files.filter(canSelect);
										const allChecked = selectable.length > 0 && selectable.every((file) => state.selected[fileKey(project.slug, file.file)] === true);
										const mixed = !allChecked && selectable.some((file) => state.selected[fileKey(project.slug, file.file)] === true);
										return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
											className: "dam-import-group",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
												className: "dam-import-group-head",
												children: [selectable.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
													className: "dam-check",
													type: "checkbox",
													checked: allChecked,
													ref: (el) => {
														if (el) el.indeterminate = mixed;
													},
													onChange: (event) => {
														const checked = event.target.checked;
														setState({
															...state,
															selected: {
																...state.selected,
																...Object.fromEntries(selectable.map((file) => [fileKey(project.slug, file.file), checked]))
															}
														});
													}
												}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: project.slug }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: project.targetScope === "user" ? t("userScopeShort") : project.targetDir })] })]
											}), project.files.map((file) => {
												const key = fileKey(project.slug, file.file);
												const statusLabel = file.state === "imported" ? t("importStateImported") : file.state === "legacy" ? t("importStateLegacy") : file.state === "modified" ? t("importStateModified") : file.state === "conflict" ? t("importStateConflict") : void 0;
												return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
													className: "dam-import-entry",
													children: [
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
															type: "checkbox",
															className: "dam-check",
															disabled: !canSelect(file),
															checked: state.selected[key] === true,
															onChange: (event) => {
																setState({
																	...state,
																	selected: {
																		...state.selected,
																		[key]: event.target.checked
																	}
																});
															}
														}),
														/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: file.name }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: file.description })] }),
														statusLabel && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
															className: "dam-note",
															children: statusLabel
														})
													]
												}, key);
											})]
										}, project.slug);
									})
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									className: "dam-import-option",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										type: "checkbox",
										className: "dam-check",
										checked: state.allToUser,
										onChange: (event) => {
											setState({
												...state,
												allToUser: event.target.checked
											});
										}
									}), t("importAllToUser")]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: "dam-note",
									children: t("importRevokeWarning")
								})
							] })
						]
					}),
					state.phase !== "applying" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("footer", {
						className: "dam-dialog-actions",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dam-btn",
							onClick: onClose,
							children: t(state.phase === "done" ? "doneAction" : "cancel")
						}), state.phase === "select" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dam-btn dam-btn-primary",
							disabled: items.length + revoke.length === 0,
							onClick: () => {
								run();
							},
							children: t("importApplyCount", {
								n: items.length,
								r: revoke.length
							})
						})]
					})
				]
			});
		}
		// src/types.ts
		/** 用户级作用域的目录名(下划线前缀避免与项目 slug `--...--` 冲突)。 */
		const USER_SCOPE_DIR = "_user";
		// src/client/MemoryActivity.tsx
		const outcomeLabels = {
			completed: "auditRunCompleted",
			"no-transcript": "auditRunNoTranscript",
			"no-route": "auditRunNoRoute",
			unavailable: "auditRunUnavailable",
			truncated: "auditRunTruncated",
			"invalid-output": "auditRunInvalid",
			aborted: "auditRunAborted",
			failed: "auditRunFailed"
		};
		function memoryIdentity({ scope, slug, name }) {
			return JSON.stringify([
				scope,
				slug,
				name
			]);
		}
		function projectRows(timeline) {
			return [...Map.groupBy(timeline, (record) => record.cwd).entries()].map(([cwd, records]) => ({
				cwd,
				sessions: new Set(records.map((record) => record.sessionId)).size,
				injections: records.length,
				avgBytes: Math.round(records.reduce((sum, record) => sum + record.bytes, 0) / records.length),
				truncated: records.reduce((sum, record) => sum + record.truncated, 0),
				lastTs: Math.max(...records.map((record) => record.ts)),
				memories: 0
			})).sort((a, b) => b.injections - a.injections || b.lastTs - a.lastTs);
		}
		function MemoryActivity({ t, stats, active, loadWorkspace, ...view }) {
			const [chosenWorkspace, setWorkspace] = (0, react.useState)("");
			const [result, setResult] = (0, react.useState)(null);
			const [retry, setRetry] = (0, react.useState)(0);
			const workspaces = stats.workspaces ?? [];
			const workspace = workspaces.includes(chosenWorkspace) ? chosenWorkspace : "";
			const current = result?.cwd === workspace && result.source === stats ? result : null;
			const selected = workspace === "" ? stats : current?.data;
			(0, react.useEffect)(() => {
				if (!active || workspace === "") return;
				const request = new AbortController();
				loadWorkspace(workspace, request.signal).then((data) => {
					if (!request.signal.aborted) setResult({
						cwd: workspace,
						source: stats,
						data
					});
				}).catch(() => {
					if (!request.signal.aborted) setResult({
						cwd: workspace,
						source: stats,
						data: null
					});
				});
				return () => request.abort();
			}, [
				active,
				workspace,
				stats,
				retry,
				loadWorkspace
			]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [workspaces.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dam-audit-toolbar",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
					htmlFor: "dam-audit-workspace",
					children: t("auditWorkspace")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
					id: "dam-audit-workspace",
					className: "dam-select",
					value: workspace,
					onChange: (event) => setWorkspace(event.target.value),
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
						value: "",
						children: t("projectScope")
					}), workspaces.map((cwd) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
						value: cwd,
						children: cwd === "unknown" ? t("auditUnknownWorkspace") : cwd
					}, cwd))]
				})]
			}), selected ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ActivityView, {
				t,
				stats: selected,
				active,
				...view
			}, workspace) : current?.data === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dam-actions",
				role: "alert",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "dam-note",
					children: t("actionUnavailable")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "dam-btn",
					onClick: () => {
						setResult(null);
						setRetry((n) => n + 1);
					},
					children: t("retry")
				})]
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "dam-note",
				role: "status",
				children: t("loading")
			})] });
		}
		function ActivityView({ t, stats, groups, budget, active, onLocate, canLocate }) {
			const [selectedKey, setSelectedKey] = (0, react.useState)(null);
			const [sortBy, setSortBy] = (0, react.useState)("injected");
			const [showAllMemories, setShowAllMemories] = (0, react.useState)(false);
			const [showAllProjects, setShowAllProjects] = (0, react.useState)(false);
			const chartRef = (0, react.useRef)(null);
			const eventRef = (0, react.useRef)(null);
			const firstIndex = Math.max(0, stats.timeline.length - 24);
			const recent = stats.timeline.slice(firstIndex).map((record, index) => ({
				record,
				key: JSON.stringify([
					record.ts,
					record.sessionId,
					record.cwd,
					firstIndex + index
				])
			}));
			const selected = recent.find((row) => row.key === selectedKey) ?? recent.at(-1);
			const projects = stats.projects ?? projectRows(stats.timeline);
			const mean = stats.avgBytes ?? (stats.timeline.length === 0 ? 0 : Math.round(stats.timeline.reduce((sum, record) => sum + record.bytes, 0) / stats.timeline.length));
			const max = Math.max(1, budget, ...recent.map((row) => row.record.bytes));
			(0, react.useEffect)(() => {
				const chart = chartRef.current;
				const bar = chart?.querySelector("[aria-pressed=\"true\"]");
				if (!active || !chart || !bar) return;
				const bounds = chart.getBoundingClientRect();
				const button = bar.getBoundingClientRect();
				if (button.left < bounds.left) chart.scrollLeft += button.left - bounds.left - 4;
				if (button.right > bounds.right) chart.scrollLeft += button.right - bounds.right + 4;
			}, [active, selected?.key]);
			(0, react.useEffect)(() => {
				if (eventRef.current) eventRef.current.scrollTop = 0;
			}, [selected?.key]);
			const memoryRows = (0, react.useMemo)(() => {
				const known = stats.scopedMemories ?? stats.memories.map((record) => ({
					name: record.name,
					scope: "unknown",
					injectedCount: record.injectedCount,
					truncatedCount: record.truncatedCount ?? 0
				}));
				const rows = new Map(known.map((record) => [memoryIdentity(record), {
					target: record,
					injected: record.injectedCount,
					truncated: record.truncatedCount
				}]));
				for (const target of stats.searchShown ?? []) {
					const key = memoryIdentity(target);
					rows.set(key, {
						injected: 0,
						truncated: 0,
						...rows.get(key),
						target,
						shown: target.shown
					});
				}
				for (const group of groups) {
					if (stats.projectSlug === null) break;
					if (stats.projectSlug !== void 0 && group.scope === "project" && group.slug !== stats.projectSlug) continue;
					for (const memory of group.memories) {
						const target = {
							scope: group.scope,
							slug: group.slug,
							name: memory.name
						};
						const key = memoryIdentity(target);
						const previous = rows.get(key);
						if (previous || memory.reads > 0) rows.set(key, {
							injected: 0,
							truncated: 0,
							...previous,
							target,
							reads: memory.reads
						});
					}
				}
				return [...rows.values()].sort((a, b) => (b[sortBy] ?? -1) - (a[sortBy] ?? -1) || a.target.name.localeCompare(b.target.name));
			}, [
				stats.memories,
				stats.scopedMemories,
				stats.searchShown,
				stats.projectSlug,
				groups,
				sortBy
			]);
			const scopeLabel = (target) => {
				if (target.scope === "unknown") return t("auditScopeUnknown");
				if (target.scope === "user") return t("userScopeShort");
				const group = groups.find((group) => group.scope === target.scope && group.slug === target.slug);
				return group === void 0 ? target.slug ?? t("projectScope") : groupName(group, void 0, t);
			};
			const renderTarget = (target) => target.scope !== "unknown" && target.slug !== void 0 && canLocate(target) ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: "dam-text-action",
				onClick: () => onLocate(target),
				children: target.name
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "dam-ellipsize",
				title: target.name,
				children: target.name
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dam-activity",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "dam-activity-overview",
						"aria-labelledby": "dam-activity-title",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dam-section-head",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
								id: "dam-activity-title",
								children: t("activityTab")
							}), stats.injections > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "dam-note",
								children: t("auditSummary", {
									injections: stats.injections,
									sessions: stats.sessions,
									bytes: formatBytes(mean)
								})
							})] }), recent.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dam-chart-legend",
								children: [recent.some(({ record }) => record.truncated > 0) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dam-legend-excluded",
									children: t("auditTruncated")
								}), budget > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "dam-legend-limit",
									children: [
										t("indexLimit"),
										" ",
										formatBytes(budget)
									]
								})]
							})]
						}), recent.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dam-empty dam-empty-inline",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("auditEmpty") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("auditEmptyHint") })]
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dam-activity-split",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("figure", {
								className: "dam-chart",
								"aria-label": t("auditLatest", { n: recent.length }),
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dam-chart-axes",
										"aria-hidden": "true",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: formatBytes(max) }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: formatBytes(Math.round(max / 2)) }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "0" })
										]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "dam-chart-scroll",
										ref: chartRef,
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dam-chart-plot",
											style: { minWidth: recent.length * 22 },
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													className: "dam-chart-mid",
													"aria-hidden": "true"
												}),
												budget > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													className: "dam-chart-limit",
													"aria-hidden": "true",
													style: { bottom: `${budget * 100 / max}%` }
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													className: "dam-chart-bars",
													role: "group",
													"aria-label": t("auditVolume"),
													onKeyDown: (event) => {
														const index = recent.findIndex((row) => row.key === selected?.key);
														const last = recent.length - 1;
														const next = event.key === "ArrowLeft" ? Math.max(0, index - 1) : event.key === "ArrowRight" ? Math.min(last, index + 1) : event.key === "Home" ? 0 : event.key === "End" ? last : null;
														if (next === null) return;
														event.preventDefault();
														setSelectedKey(recent[next].key);
														event.currentTarget.querySelectorAll("button")[next]?.focus({ preventScroll: true });
													},
													children: recent.map(({ key, record }) => {
														const label = t("auditSelect", {
															date: formatDate(record.ts),
															project: workspaceName(record.cwd) || t("auditUnknownWorkspace"),
															bytes: formatBytes(record.bytes),
															n: record.truncated
														});
														return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: "dam-chart-bar",
															"aria-pressed": selected?.key === key,
															tabIndex: selected?.key === key ? 0 : -1,
															"data-excluded": record.truncated > 0 ? "true" : void 0,
															title: label,
															"aria-label": label,
															onClick: () => {
																setSelectedKey(key);
															},
															children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
																"aria-hidden": "true",
																style: { height: `${Math.max(1, record.bytes * 100 / max)}%` }
															})
														}, key);
													})
												})
											]
										})
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("figcaption", { children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: formatDate(recent[0].record.ts) }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("auditLatest", { n: recent.length }) }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: formatDate(recent.at(-1).record.ts) })
									] })
								]
							}), selected && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("article", {
								className: "dam-event",
								ref: eventRef,
								"aria-live": "polite",
								"aria-labelledby": "dam-event-title",
								tabIndex: 0,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dam-event-head",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
												id: "dam-event-title",
												className: "dam-ellipsize",
												title: selected.record.cwd,
												children: workspaceName(selected.record.cwd) || t("auditUnknownWorkspace")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("time", {
												dateTime: new Date(selected.record.ts).toISOString(),
												children: formatDate(selected.record.ts)
											}),
											selected.record.sessionId && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
												className: "dam-event-session dam-note",
												children: [
													t("auditSession"),
													" ",
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: selected.record.sessionId })
												]
											})
										] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dl", {
											className: "dam-event-metrics",
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("auditVolume") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: formatBytes(selected.record.bytes) })] }),
												selected.record.budget !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("auditHistoricalBudget") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: formatBytes(selected.record.budget) })] }),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													"data-result": "included",
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("auditEventMemory") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: selected.record.count })]
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													"data-result": selected.record.truncated > 0 ? "excluded" : void 0,
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("auditTruncated") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: selected.record.truncated })]
												})
											]
										})]
									}),
									selected.record.frozen !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "dam-note",
										children: t(selected.record.frozen ? "auditFrozen" : "auditProvisional")
									}),
									selected.record.items?.length || selected.record.injected?.length || selected.record.truncatedNames?.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dam-event-content",
										children: [
											selected.record.items === void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
												className: "dam-note dam-event-legacy",
												children: t("auditLegacyDetails")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AuditItems, {
												result: "included",
												title: t("auditEventMemory"),
												event: selected.record,
												count: selected.record.count,
												scopeLabel,
												renderTarget
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AuditItems, {
												result: "excluded",
												title: t("auditEventTruncated"),
												event: selected.record,
												count: selected.record.truncated,
												scopeLabel,
												renderTarget
											})
										]
									}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "dam-note",
										children: t("auditEventNoNames")
									})
								]
							})]
						})]
					}),
					stats.consolidationEnabled !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "dam-surface",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
							className: "dam-section-head",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("auditConsolidation") })
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dam-audit-run",
							children: [!stats.consolidationEnabled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "dam-note",
								children: t("auditRunDisabled")
							}), stats.consolidation ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t(outcomeLabels[stats.consolidation.outcome]) }),
								" · ",
								formatDate(stats.consolidation.ts)
							] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
								className: "dam-note",
								children: [
									workspaceName(stats.consolidation.cwd),
									" · ",
									t("auditRunCounts", {
										candidates: stats.consolidation.candidates,
										written: stats.consolidation.written
									})
								]
							})] }) : stats.consolidationEnabled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "dam-note",
								children: t("auditRunEmpty")
							})]
						})]
					}),
					(memoryRows.length > 0 || projects.length > 0) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dam-audit-tables",
						children: [memoryRows.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
							className: "dam-surface",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
									className: "dam-section-head",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("auditByMemory") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "dam-note",
										children: t("auditComparisonNote")
									})] })
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "dam-table-scroll",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("table", {
										className: "dam-data-table",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
											scope: "col",
											children: t("memoryName")
										}), [
											["injected", "statsProjectInjections"],
											["truncated", "auditTruncated"],
											["shown", "memoryShown"],
											["reads", "memoryReads"]
										].map(([key, label]) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
											scope: "col",
											"aria-sort": sortBy === key ? "descending" : "none",
											children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
												className: "dam-column-sort",
												type: "button",
												onClick: () => {
													setSortBy(key);
												},
												children: [t(label), sortBy === key && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													"aria-hidden": "true",
													children: "↓"
												})]
											})
										}, key))] }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tbody", { children: (showAllMemories ? memoryRows : memoryRows.slice(0, 8)).map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("th", {
												scope: "row",
												children: [renderTarget(row.target), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dam-note",
													children: scopeLabel(row.target)
												})]
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: row.injected }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: row.truncated }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: row.shown ?? (stats.searchShown !== void 0 && row.target.scope !== "unknown" ? 0 : "—") }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: row.reads ?? "—" })
										] }, memoryIdentity(row.target))) })]
									})
								}),
								memoryRows.length > 8 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dam-btn dam-btn-quiet dam-more",
									"aria-expanded": showAllMemories,
									onClick: () => {
										setShowAllMemories((v) => !v);
									},
									children: showAllMemories ? t("auditLessRows") : t("auditAllRows", { n: memoryRows.length })
								})
							]
						}), projects.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
							className: "dam-surface",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
									className: "dam-section-head",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("auditByWorkspace") }), stats.projects === void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "dam-note",
										children: t("statsProjectsRecent")
									})] })
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "dam-table-scroll",
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("table", {
										className: "dam-data-table",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
												scope: "col",
												children: t("auditWorkspace")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
												scope: "col",
												children: t("statsProjectInjections")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
												scope: "col",
												children: t("auditTruncated")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
												scope: "col",
												children: t("statsProjectAvg")
											})
										] }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tbody", { children: (showAllProjects ? projects : projects.slice(0, 8)).map((project) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
												scope: "row",
												children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dam-ellipsize",
													title: project.cwd,
													children: workspaceName(project.cwd) || t("auditUnknownWorkspace")
												})
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: project.injections }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: project.truncated }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: formatBytes(project.avgBytes) })
										] }, project.cwd)) })]
									})
								}),
								projects.length > 8 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dam-btn dam-btn-quiet dam-more",
									"aria-expanded": showAllProjects,
									onClick: () => {
										setShowAllProjects((v) => !v);
									},
									children: showAllProjects ? t("auditLessRows") : t("auditAllRows", { n: projects.length })
								})
							]
						})]
					})
				]
			});
		}
		function AuditItems({ result, title, event, count, scopeLabel, renderTarget }) {
			const included = result === "included";
			const names = included ? event.injected : event.truncatedNames;
			const targets = event.items === void 0 ? (names ?? []).map((name) => ({
				name,
				scope: "unknown"
			})) : event.items.filter((item) => item.included === included).map((item) => ({
				name: item.name,
				scope: item.scope,
				slug: item.scope === "user" ? USER_SCOPE_DIR : event.projectSlug
			}));
			if (targets.length === 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				"data-result": result,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h4", { children: [title, count > targets.length && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "dam-note",
					children: [
						" ",
						targets.length,
						" / ",
						count
					]
				})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", { children: targets.map((target, i) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", { children: [renderTarget(target), target.scope !== "unknown" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: "dam-note",
					children: ["· ", scopeLabel(target)]
				})] }, `${i}:${memoryIdentity(target)}`)) })]
			});
		}
		// src/procedure.ts
		const PROCEDURE_SECTIONS = [
			"preconditions",
			"steps",
			"verification",
			"source"
		];
		const headings = /^[ \t]{0,3}##[ \t]+(Preconditions|前置条件|Steps|步骤|Verification|验证|Source|来源)[ \t]*\r?$/gim;
		const labels = {
			preconditions: "preconditions",
			前置条件: "preconditions",
			steps: "steps",
			步骤: "steps",
			verification: "verification",
			验证: "verification",
			source: "source",
			来源: "source"
		};
		/** A small Markdown convention shared by the editor, storage, and Agent tools. */
		function parseProcedure(body) {
			const matches = [...body.matchAll(headings)];
			if (matches.length !== PROCEDURE_SECTIONS.length || body.slice(0, matches[0].index).trim() !== "") return void 0;
			const result = {};
			for (const [index, match] of matches.entries()) {
				const section = PROCEDURE_SECTIONS[index];
				const text = body.slice(match.index + match[0].length, matches[index + 1]?.index).trim();
				if (labels[match[1].toLowerCase()] !== section || !/[\p{L}\p{N}]/u.test(text)) return void 0;
				result[section] = text;
			}
			return result;
		}
		// src/client/PanelDialog.tsx
		function PanelDialog({ t, title, wide, children, onClose }) {
			const titleId = (0, react.useId)();
			const ref = (0, react.useRef)(null);
			(0, react.useLayoutEffect)(() => {
				const dialog = ref.current;
				dialog?.showModal();
				return () => dialog?.close();
			}, []);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dialog", {
				ref,
				className: wide ? "dam-dialog dam-dialog-wide" : "dam-dialog",
				"aria-labelledby": titleId,
				onCancel: (event) => {
					event.preventDefault();
					onClose();
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
					className: "dam-dialog-head",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
						id: titleId,
						children: title
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "dam-icon-btn",
						"aria-label": t("closeDialog"),
						onClick: onClose,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, { name: "close" })
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dam-dialog-body",
					children
				})]
			});
		}
		// src/client/MemoryHistory.tsx
		const issueLabels = {
			missing: "historyMissing",
			unconfirmed: "historyUnconfirmed",
			conflict: "historyConflict",
			cycle: "historyCycle",
			limit: "historyLimit"
		};
		const timeErrors = {
			"invalid-time": "historyTimeInvalid",
			"incomplete-history": "historyTimeIncomplete",
			"unconfirmed-time": "historyTimeUnconfirmed",
			"conflicting-dates": "historyTimeConflict",
			"outside-interval": "historyTimeOutside",
			disputed: "historyTimeDisputed"
		};
		function MemoryHistory({ t, history, anchor, timeLookup, onClose, onLocate }) {
			const [selectedName, setSelectedName] = (0, react.useState)(anchor);
			const [query, setQuery] = (0, react.useState)("");
			const [submitted, setSubmitted] = (0, react.useState)(null);
			const snapshot = submitted === null || !timeLookup ? null : resolveMemoryAt({
				...history,
				versions: history.versions.map(({ name, status, validFromMs, validUntilMs }) => ({
					name,
					status,
					validFrom: validFromMs,
					validUntil: validUntilMs
				}))
			}, parseLocalDateTime(submitted) ?? NaN);
			const selected = snapshot === null ? history.versions.find((version) => version.name === selectedName) ?? history.versions[0] : snapshot.state === "available" ? history.versions.find((version) => version.name === snapshot.version.name) : void 0;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(PanelDialog, {
				t,
				title: t("historyTitle"),
				wide: true,
				onClose,
				children: [history.issues.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
					className: "dam-history-issues",
					children: history.issues.map((issue, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
						className: "dam-note",
						children: [
							t(issueLabels[issue.kind]),
							" ",
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: issue.name }),
							issue.related && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [" · ", /* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: issue.related.join(", ") })] })
						]
					}, index))
				}), history.versions.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
					timeLookup && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
						className: "dam-history-date",
						onSubmit: (event) => {
							event.preventDefault();
							setSubmitted(query);
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
								htmlFor: "dam-history-at",
								children: t("historyTimeLabel")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								id: "dam-history-at",
								type: "datetime-local",
								step: "0.001",
								required: true,
								value: query,
								onChange: (event) => {
									setQuery(event.target.value);
									setSubmitted(null);
								}
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "submit",
								className: "dam-btn",
								children: t("historyTimeLookup")
							})
						]
					}),
					snapshot !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dam-history-result dam-note",
						role: "status",
						children: snapshot.state === "available" ? snapshot.until === void 0 ? t("historyTimeFrom", { from: formatDate(snapshot.from) }) : t("historyTimeRange", {
							from: formatDate(snapshot.from),
							until: formatDate(snapshot.until)
						}) : t(timeErrors[snapshot.state])
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dam-split dam-history-split",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dam-split-nav",
							role: "group",
							"aria-label": t("historyTitle"),
							children: history.versions.map((version) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								className: "dam-split-option",
								"aria-pressed": selected?.name === version.name,
								onClick: () => {
									setSelectedName(version.name);
									setSubmitted(null);
								},
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: entryTitle(version) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MemoryStatus, {
									memory: version,
									t
								})]
							}, version.name))
						}), selected && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
							className: "dam-history-version",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: entryTitle(selected) }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: selected.description }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dam-actions",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(MemoryStatus, {
										memory: selected,
										t,
										includeTrust: true
									}), selected.name === history.latest && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dam-note",
										children: t("historyLatest")
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: "dam-note",
									children: selected.validFromMs === void 0 ? t("historyTimeUnconfirmed") : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
										t("effectiveTime"),
										" · ",
										formatDate(selected.validFromMs)
									] })
								}),
								selected.validUntilMs !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
									className: "dam-note",
									children: [
										t("recordValidity"),
										" · ",
										formatDate(selected.validUntilMs)
									]
								}),
								selected.name !== anchor && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "dam-btn",
									onClick: () => onLocate(selected),
									children: [t("historyOpenRecord"), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
										name: "chevron",
										size: 14
									})]
								})
							]
						})]
					})
				] })]
			});
		}
		// src/client/EventTimeline.tsx
		function eventMonthKey(memory) {
			return memory.occurredOn?.slice(0, 7) ?? "unknown";
		}
		function eventMonthCounts(records) {
			const counts = /* @__PURE__ */ new Map();
			for (const record of records) {
				const key = eventMonthKey(record);
				counts.set(key, (counts.get(key) ?? 0) + 1);
			}
			const months = [...counts].filter(([key]) => key !== "unknown").sort(([a], [b]) => b.localeCompare(a));
			const unknown = counts.get("unknown");
			if (unknown !== void 0) months.push(["unknown", unknown]);
			return months;
		}
		function EventTimeline({ t, records, value, disabled, onChange }) {
			const months = eventMonthCounts(records);
			const peak = months.reduce((largest, [, count]) => Math.max(largest, count), 1);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: "dam-event-timeline",
				"aria-label": t("eventTimeline"),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("eventOccurredOn") }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dam-event-months",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "dam-btn dam-event-month",
						"aria-pressed": value === "all",
						disabled,
						onClick: () => onChange("all"),
						children: t("eventAllMonths", { n: records.length })
					}), months.map(([month, count]) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						className: "dam-btn dam-event-month",
						"aria-pressed": value === month,
						disabled,
						onClick: () => onChange(month),
						children: [t(month === "unknown" ? "eventUnknownMonth" : "eventMonth", {
							month,
							n: count
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dam-event-month-bar",
							style: { width: String(count / peak * 100) + "%" },
							"aria-hidden": "true"
						})]
					}, month))]
				})]
			});
		}
		// src/client/MemoryLibrary.tsx
		const procedureLabels = {
			preconditions: "procedurePreconditions",
			steps: "procedureSteps",
			verification: "procedureVerification",
			source: "procedureSource"
		};
		function MemoryLibrary({ t, groups, workspaceCwd, revision, effectiveTimeEditing, active, busy, target, search, read, write, del, act, onImport, onEditing }) {
			const [query, setQuery] = (0, react.useState)("");
			const [scope, setScope] = (0, react.useState)("all");
			const [kind, setKind] = (0, react.useState)("all");
			const [month, setMonth] = (0, react.useState)("all");
			const timeline = kind === "event";
			const [status, setStatus] = (0, react.useState)("all");
			const [selectedKey, setSelectedKey] = (0, react.useState)(null);
			const [showDetail, setShowDetail] = (0, react.useState)(false);
			const [indexPreviewKey, setIndexPreviewKey] = (0, react.useState)(null);
			const [historyKey, setHistoryKey] = (0, react.useState)(null);
			const [bodyResult, setBodyResult] = (0, react.useState)(null);
			const [searchResult, setSearchResult] = (0, react.useState)(null);
			const [readRetry, setReadRetry] = (0, react.useState)(0);
			const [editing, setEditing] = (0, react.useState)(null);
			const [deleteKey, setDeleteKey] = (0, react.useState)(null);
			const [returnFocus, setReturnFocus] = (0, react.useState)(false);
			const lastTarget = (0, react.useRef)(null);
			const headingRef = (0, react.useRef)(null);
			const searchRef = (0, react.useRef)(null);
			const total = groups.reduce((n, g) => n + g.memories.length, 0);
			const needle = query.trim().toLowerCase();
			const filtering = needle.length > 0 || scope !== "all" || kind !== "all" || status !== "all";
			const searchUser = scope === "all" || scope === "user";
			const searchCwd = groups.find((group) => scope === `workspace:${group.key}`)?.workspaceCwd ?? (scope === "all" || scope === "current" || scope === "project" ? workspaceCwd : void 0);
			const searchKey = JSON.stringify([
				needle,
				searchUser,
				searchCwd,
				revision
			]);
			const needsSearch = needle.length > 0 && (searchUser || searchCwd !== void 0);
			const currentSearch = needsSearch && searchResult?.key === searchKey ? searchResult : null;
			const searching = needsSearch && currentSearch === null;
			(0, react.useEffect)(() => {
				if (!active || !needsSearch) return;
				const request = new AbortController();
				const timer = setTimeout(() => {
					search({
						query: needle,
						user: searchUser,
						cwd: searchCwd
					}, request.signal).then(({ hits }) => {
						if (!request.signal.aborted) setSearchResult({
							key: searchKey,
							hits
						});
					}).catch(() => {
						if (!request.signal.aborted) setSearchResult({
							key: searchKey,
							failed: true
						});
					});
				}, 180);
				return () => {
					clearTimeout(timer);
					request.abort();
				};
			}, [
				active,
				needsSearch,
				needle,
				searchUser,
				searchCwd,
				searchKey,
				search
			]);
			const searchHits = (0, react.useMemo)(() => new Map(currentSearch !== null && "hits" in currentSearch ? currentSearch.hits.map((hit) => [JSON.stringify([
				hit.scope,
				hit.slug,
				hit.name
			]), hit]) : []), [currentSearch]);
			const filtered = (0, react.useMemo)(() => groups.filter((group) => scope === "all" || group.scope === scope || scope === "current" && group.current || scope === `workspace:${group.key}`).toSorted((a, b) => Number(b.current === true) - Number(a.current === true) || Number(b.scope === "user") - Number(a.scope === "user")).map((group) => ({
				group,
				memories: group.memories.filter((memory) => (kind === "all" || (kind === "event" ? memory.event === true : kind === "procedure" ? memory.procedure === true : memory.type === kind)) && matchesStatus(memory, status) && (!needle || `${entryTitle(memory)}\n${memory.description}\n${memory.name}`.toLowerCase().includes(needle) || searchHits.has(JSON.stringify([
					group.scope,
					group.slug,
					memory.name
				]))))
			})).filter((result) => result.memories.length > 0), [
				groups,
				scope,
				kind,
				status,
				needle,
				searchHits
			]);
			const timelineRecords = (0, react.useMemo)(() => timeline ? filtered.flatMap((row) => row.memories) : [], [timeline, filtered]);
			const results = (0, react.useMemo)(() => timeline ? filtered.map((row) => ({
				group: row.group,
				memories: row.memories.filter((memory) => month === "all" || eventMonthKey(memory) === month).toSorted((a, b) => (b.occurredOn ?? "").localeCompare(a.occurredOn ?? "") || (b.createdMs ?? 0) - (a.createdMs ?? 0) || a.name.localeCompare(b.name))
			})).filter((row) => row.memories.length > 0) : filtered, [
				filtered,
				month,
				timeline
			]);
			const matches = results.reduce((n, row) => n + row.memories.length, 0);
			const first = results[0];
			const selectedGroup = results.find(({ group, memories }) => memories.some((memory) => entryKey(group, memory.name) === selectedKey));
			const selectedMemory = selectedGroup?.memories.find((memory) => entryKey(selectedGroup.group, memory.name) === selectedKey);
			const entry = editing?.entry ?? (selectedGroup && selectedMemory ? {
				group: selectedGroup.group,
				memory: selectedMemory
			} : first === void 0 ? null : {
				group: first.group,
				memory: first.memories[0]
			});
			const activeKey = entry === null ? null : entryKey(entry.group, entry.memory.name);
			const name = entry?.memory.name;
			const groupMemories = entry?.group.memories;
			const history = (0, react.useMemo)(() => groupMemories !== void 0 && name !== void 0 ? buildMemoryHistory(groupMemories, name) : null, [groupMemories, name]);
			const entryScope = entry?.group.scope;
			const entryCwd = editing !== null ? editing.cwd : entryScope === "project" && entry?.group.current ? workspaceCwd : void 0;
			const editable = entryScope === "user" || entryCwd !== void 0;
			const requestKey = `${revision}:${readRetry}:${activeKey ?? ""}:${entryCwd ?? ""}`;
			const currentBody = bodyResult?.key === requestKey ? bodyResult : null;
			const procedure = entry?.memory.procedure && currentBody !== null && "body" in currentBody ? parseProcedure(currentBody.body) : void 0;
			(0, react.useEffect)(() => {
				if (!active || !editable || name === void 0 || entryScope === void 0) return;
				let canceled = false;
				read({
					name,
					scope: entryScope,
					cwd: entryCwd
				}).then((detail) => {
					if (!canceled) setBodyResult({
						key: requestKey,
						body: detail.body
					});
				}).catch(() => {
					if (!canceled) setBodyResult({
						key: requestKey,
						failed: true
					});
				});
				return () => {
					canceled = true;
				};
			}, [
				active,
				editable,
				name,
				entryScope,
				entryCwd,
				requestKey,
				read
			]);
			(0, react.useEffect)(() => {
				if (target === null || target === lastTarget.current || editing !== null) return;
				lastTarget.current = target;
				setQuery("");
				setScope("all");
				setKind("all");
				setMonth("all");
				setStatus("all");
				setSelectedKey(entryKey(target.group, target.memory.name));
				setDeleteKey(null);
				setShowDetail(true);
			}, [target, editing]);
			(0, react.useEffect)(() => {
				if (!showDetail || !active || activeKey === null) return;
				headingRef.current?.focus({ preventScroll: true });
			}, [
				showDetail,
				active,
				activeKey,
				target
			]);
			(0, react.useEffect)(() => {
				if (!active || !returnFocus) return;
				const row = activeKey === null ? null : document.getElementById(`dam-record-${activeKey}`);
				if (row === null) searchRef.current?.focus();
				else row.focus({ preventScroll: true });
				setReturnFocus(false);
			}, [
				returnFocus,
				active,
				activeKey
			]);
			const choose = (group, memory) => {
				setSelectedKey(entryKey(group, memory.name));
				setDeleteKey(null);
				setShowDetail(true);
			};
			const back = () => {
				setShowDetail(false);
				setDeleteKey(null);
				setReturnFocus(true);
			};
			const resetFilters = () => {
				setQuery("");
				setScope("all");
				setKind("all");
				setMonth("all");
				setStatus("all");
				setShowDetail(false);
			};
			const beginEdit = () => {
				if (entry === null || currentBody === null || !("body" in currentBody)) return;
				setEditing({
					entry,
					body: currentBody.body,
					cwd: entryCwd
				});
				setDeleteKey(null);
				onEditing(true);
			};
			const finishEdit = () => {
				setEditing(null);
				onEditing(false);
			};
			const update = (patch, keepBody) => {
				if (!entry || !editable) return Promise.resolve(false);
				const { group, memory } = entry;
				const snapshot = {
					name: memory.name,
					scope: group.scope,
					cwd: entryCwd
				};
				return act(async () => {
					const body = keepBody ? (await read(snapshot)).body : patch.body ?? "";
					const flags = memory.procedure && patch.status === "verified" && !keepBody ? {} : {
						pinned: memory.pinned,
						disabled: memory.disabled
					};
					return write({
						...snapshot,
						title: memory.title,
						description: memory.description,
						type: memory.type,
						body,
						...flags,
						...patch
					});
				});
			};
			const verify = () => {
				if (!entry?.memory.procedure) update({ status: "verified" }, true);
				else if (procedure !== void 0 && currentBody !== null && "body" in currentBody) update({
					status: "verified",
					body: currentBody.body
				}, false);
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dam-library-tools",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dam-search",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
								name: "search",
								size: 16
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								ref: searchRef,
								type: "search",
								name: "memory-search",
								autoComplete: "off",
								spellCheck: false,
								maxLength: 256,
								value: query,
								placeholder: t("searchPlaceholder"),
								"aria-label": t("searchPlaceholder"),
								disabled: editing !== null,
								onChange: (event) => {
									setQuery(event.target.value);
									setMonth("all");
									setShowDetail(false);
									setDeleteKey(null);
								}
							}),
							query && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dam-icon-btn",
								"aria-label": t("clearSearch"),
								disabled: editing !== null,
								onClick: () => {
									setQuery("");
									setMonth("all");
									setShowDetail(false);
									searchRef.current?.focus();
								},
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
									name: "close",
									size: 14
								})
							})
						]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dam-filters",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
								className: "dam-select",
								"aria-label": t("scopeFilter"),
								value: scope,
								disabled: editing !== null,
								onChange: (event) => {
									setScope(event.target.value);
									setMonth("all");
									setShowDetail(false);
									setDeleteKey(null);
								},
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "all",
										children: t("allScopes")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "user",
										children: t("userScopeShort")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "current",
										children: t("currentScope")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "project",
										children: t("projectScope")
									}),
									groups.some((g) => g.scope === "project" && !g.current) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("optgroup", {
										label: t("auditWorkspace"),
										children: groups.filter((g) => g.scope === "project" && !g.current).map((g) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: `workspace:${g.key}`,
											children: groupName(g, workspaceCwd, t)
										}, g.key))
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
								className: "dam-select",
								"aria-label": t("typeFilter"),
								value: kind,
								disabled: editing !== null,
								onChange: (event) => {
									setKind(event.target.value);
									setMonth("all");
									setShowDetail(false);
									setDeleteKey(null);
								},
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "all",
										children: t("allTypes")
									}),
									groups.some((group) => group.memories.some((memory) => memory.event)) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "event",
										children: t("eventTimeline")
									}),
									Object.entries(memoryTypes).map(([value, label]) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value,
										children: t(label)
									}, value)),
									groups.some((group) => group.memories.some((memory) => memory.procedure)) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "procedure",
										children: t("procedureLabel")
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
								className: "dam-select",
								"aria-label": t("statusFilter"),
								value: status,
								disabled: editing !== null,
								onChange: (event) => {
									setStatus(event.target.value);
									setMonth("all");
									setShowDetail(false);
									setDeleteKey(null);
								},
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "all",
									children: t("allStatuses")
								}), Object.entries(memoryStatuses).map(([value, label]) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value,
									children: t(label)
								}, value))]
							})
						]
					})]
				}),
				needle && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "dam-note dam-search-status",
					role: "status",
					children: t(searching ? "searchingBodies" : currentSearch !== null && "failed" in currentSearch ? "searchBodyFailed" : !needsSearch ? "searchMetadataOnly" : "searchBodyScope")
				}),
				timeline && timelineRecords.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(EventTimeline, {
					t,
					records: timelineRecords,
					value: month,
					disabled: editing !== null,
					onChange: (value) => {
						setMonth(value);
						setShowDetail(false);
						setDeleteKey(null);
					}
				}),
				total === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dam-empty",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("emptyTitle") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("emptyLibrary") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dam-btn",
							onClick: onImport,
							children: t("importBtn")
						})
					]
				}) : matches === 0 && !editing ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dam-empty",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t(searching ? "searchingBodies" : timeline ? "eventNoMatches" : "noSearchHits") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "dam-btn",
						onClick: resetFilters,
						children: t("clearFilters")
					})]
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dam-library-grid",
					"data-detail": showDetail ? "open" : "closed",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "dam-record-list",
						"aria-label": t("resultList"),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dam-record-columns",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									"aria-live": "polite",
									children: filtering ? t("filteredCount", {
										n: matches,
										total
									}) : t("memoryCount", { n: total })
								}), filtering && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dam-text-action",
									disabled: editing !== null,
									onClick: resetFilters,
									children: t("clearFilters")
								})] }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("memoryState") }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("memoryReads") })
							]
						}), results.map(({ group, memories }) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
							className: "dam-record-group",
							"aria-label": groupName(group, workspaceCwd, t),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h3", {
								className: "dam-record-group-head",
								"data-scope": group.current ? "current" : group.scope,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
										name: group.scope === "user" ? "user" : "folder",
										size: 14
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dam-ellipsize",
										title: group.slug,
										children: groupName(group, workspaceCwd, t)
									}),
									group.current && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dam-group-caption",
										children: t("currentBadge")
									}),
									group.scope === "project" && !group.current && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dam-group-caption",
										children: t("readonlyBadge")
									})
								]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
								className: "dam-records",
								children: memories.map((memory) => {
									const key = entryKey(group, memory.name);
									const hit = searchHits.get(JSON.stringify([
										group.scope,
										group.slug,
										memory.name
									]));
									const summary = hit === void 0 ? memory.description : `${t(hit.field === "body" ? "searchHitBody" : "searchHitKeyword")} · ${hit.excerpt}`;
									return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										className: "dam-record",
										id: `dam-record-${key}`,
										"data-kind": memory.type,
										"aria-current": key === activeKey ? "true" : void 0,
										disabled: editing !== null && key !== activeKey,
										onClick: () => {
											choose(group, memory);
										},
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
												className: "dam-record-main",
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
													className: "dam-record-title",
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: "dam-ellipsize",
														children: entryTitle(memory)
													}), memory.pinned && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
														name: "pin",
														size: 13
													})]
												}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
													className: "dam-record-summary",
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: "dam-record-kind",
														children: memory.event ? memory.occurredOn ?? t("eventUnknownDate") : memory.procedure ? t("procedureLabel") : memoryTypeLabel(memory.type, t)
													}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: "dam-ellipsize",
														title: summary,
														children: summary
													})]
												})]
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)(MemoryStatus, {
												memory,
												t
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "dam-record-reads",
												children: memory.reads
											})
										]
									}) }, key);
								})
							})]
						}, group.key))]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("aside", {
						className: "dam-inspector",
						"aria-label": t("recordDetails"),
						children: entry === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "dam-note",
							children: t("pickMemory")
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								className: "dam-btn dam-btn-quiet dam-back",
								disabled: editing !== null,
								onClick: back,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, { name: "back" }), t("backToList")]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
								className: "dam-inspector-head",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dam-inspector-location",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
												name: entry.group.scope === "user" ? "user" : "folder",
												size: 14
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "dam-ellipsize",
												title: entry.group.slug,
												children: groupName(entry.group, workspaceCwd, t)
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "dam-inspector-kind",
												"data-kind": entry.memory.type,
												children: entry.memory.event ? t("trackedEvent") : entry.memory.procedure ? t("procedureLabel") : memoryTypeLabel(entry.memory.type, t)
											})
										]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
										ref: headingRef,
										tabIndex: -1,
										children: entryTitle(entry.memory)
									}),
									entry.memory.description ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: entry.memory.description }) : null
								]
							}),
							editing !== null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MemoryEditor, {
								t,
								memory: editing.entry.memory,
								body: editing.body,
								effectiveTimeEditing,
								busy,
								onCancel: finishEdit,
								onSave: async (patch) => {
									if (await update(patch, false)) finishEdit();
								}
							}, activeKey) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dl", {
									className: "dam-record-facts",
									children: [
										entry.memory.event && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("eventOccurredOn") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: entry.memory.occurredOn ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("time", {
											dateTime: entry.memory.occurredOn,
											children: entry.memory.occurredOn
										}) : t("eventUnknownDate") })] }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("memoryState") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", {
											className: "dam-detail-states",
											children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MemoryStatus, {
												memory: entry.memory,
												t,
												includeTrust: true
											})
										})] }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("memoryReads") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: entry.memory.reads })] }),
										(entry.memory.legacyReads ?? 0) > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("memoryLegacyReads") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: entry.memory.legacyReads })] }),
										entry.memory.indexed !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("diskIndex") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: t(entry.memory.indexed ? "indexIncluded" : "indexExcluded") })] }),
										entry.memory.updatedMs !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("recordUpdated") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: formatDate(entry.memory.updatedMs) })] }),
										entry.memory.validUntilMs !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("recordValidity") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: formatDate(entry.memory.validUntilMs) })] }),
										entry.memory.validFromMs !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("effectiveTime") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: formatDate(entry.memory.validFromMs) })] })
									]
								}),
								history && (history.versions.length > 1 || history.issues.length > 0 || entry.memory.validFromMs !== void 0) && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dam-btn dam-history-button",
									"aria-haspopup": "dialog",
									onClick: () => {
										setShowDetail(true);
										setHistoryKey(activeKey);
									},
									children: t("historyTitle")
								}), historyKey !== null && historyKey === activeKey && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MemoryHistory, {
									t,
									anchor: entry.memory.name,
									history,
									timeLookup: effectiveTimeEditing,
									onClose: () => setHistoryKey(null),
									onLocate: (memory) => {
										setHistoryKey(null);
										resetFilters();
										choose(entry.group, memory);
									}
								})] }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
									className: "dam-body-section",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t(entry.memory.procedure ? "procedureLabel" : "bodyField") }), !editable ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "dam-note",
										children: t("projectNeedsSession")
									}) : currentBody === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "dam-note",
										role: "status",
										children: t("bodyLoading")
									}) : "failed" in currentBody ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dam-actions",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
											className: "dam-note",
											children: t("bodyLoadFailed")
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: "dam-btn",
											onClick: () => {
												setReadRetry((n) => n + 1);
											},
											children: t("retry")
										})]
									}) : procedure === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [entry.memory.procedure && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "dam-danger-text",
										children: t("procedureFormatInvalid")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("pre", {
										className: "dam-body",
										children: currentBody.body || "—"
									})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dl", {
										className: "dam-procedure-body",
										children: PROCEDURE_SECTIONS.map((section) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t(procedureLabels[section]) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("pre", {
											className: "dam-body",
											children: procedure[section]
										}) })] }, section))
									})]
								}),
								entry.memory.importedFrom && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: "dam-note",
									children: t("importedBadge")
								}),
								entry.group.indexText && !editable && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: "dam-btn dam-index-preview-button",
									"aria-haspopup": "dialog",
									onClick: () => {
										setShowDetail(true);
										setIndexPreviewKey(activeKey);
									},
									children: t("indexPreview")
								}), indexPreviewKey !== null && indexPreviewKey === activeKey && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PanelDialog, {
									t,
									title: t("indexPreview"),
									wide: true,
									onClose: () => setIndexPreviewKey(null),
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("pre", {
										className: "dam-body dam-index-preview",
										tabIndex: 0,
										"aria-label": t("indexPreview"),
										children: entry.group.indexText
									})
								})] }),
								editable && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dam-inspector-actions",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dam-actions",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
												type: "button",
												className: "dam-btn",
												disabled: busy || currentBody === null || "failed" in currentBody,
												onClick: beginEdit,
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
													name: "edit",
													size: 14
												}), t("edit")]
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dam-btn",
												disabled: busy,
												onClick: () => {
													update({ pinned: !entry.memory.pinned }, true);
												},
												children: t(entry.memory.pinned ? "unpinAction" : "pinAction")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dam-btn",
												disabled: busy,
												onClick: () => {
													update({ disabled: !entry.memory.disabled }, true);
												},
												children: t(entry.memory.disabled ? "unmuteAction" : "muteAction")
											}),
											entry.memory.status === "superseded" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dam-btn",
												disabled: busy,
												onClick: () => {
													update({
														status: "candidate",
														supersedes: ""
													}, true);
												},
												children: t("restoreAction")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dam-btn dam-btn-quiet dam-danger-text",
												disabled: busy,
												onClick: () => {
													setDeleteKey(activeKey);
												},
												children: t("delete")
											})
										]
									}), deleteKey !== null && deleteKey === activeKey && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "dam-delete-confirm",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: t("confirmDelete") }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dam-actions",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dam-btn dam-btn-danger",
												disabled: busy,
												onClick: () => {
													act(() => del({
														name: entry.memory.name,
														scope: entry.group.scope,
														cwd: entryCwd
													}), t("deleteFailed")).then((success) => {
														if (success) {
															setSelectedKey(null);
															back();
														}
													});
												},
												children: t("delete")
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dam-btn",
												disabled: busy,
												onClick: () => {
													setDeleteKey(null);
												},
												children: t("cancel")
											})]
										})]
									})]
								})
							] })
						] })
					})]
				})
			] });
		}
		function MemoryEditor({ t, memory, body, effectiveTimeEditing, busy, onCancel, onSave }) {
			const [title, setTitle] = (0, react.useState)(memory.title ?? "");
			const [description, setDescription] = (0, react.useState)(memory.description);
			const [draft, setDraft] = (0, react.useState)(body);
			const [initialDays] = (0, react.useState)(() => {
				const remaining = Math.ceil(((memory.validUntilMs ?? 0) - Date.now()) / 864e5);
				return remaining > 0 ? String(remaining) : "";
			});
			const [days, setDays] = (0, react.useState)(initialDays);
			const [initialFrom] = (0, react.useState)(() => localDateTimeValue(memory.validFromMs));
			const [from, setFrom] = (0, react.useState)(initialFrom);
			const [invalidFrom, setInvalidFrom] = (0, react.useState)(false);
			const titleRef = (0, react.useRef)(null);
			(0, react.useEffect)(() => {
				titleRef.current?.focus();
			}, []);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				className: "dam-editor",
				onSubmit: (event) => {
					event.preventDefault();
					if (busy || !description.trim()) return;
					const parsedDays = Number(days);
					if (days !== "" && !Number.isSafeInteger(parsedDays)) return;
					const validUntilMs = days === initialDays ? void 0 : days === "" ? 0 : Date.now() + parsedDays * 864e5;
					const timeChanged = effectiveTimeEditing && from !== initialFrom;
					const validFromMs = !timeChanged ? void 0 : from === "" ? 0 : parseLocalDateTime(from);
					const expiry = validUntilMs ?? memory.validUntilMs;
					if (timeChanged && (validFromMs === void 0 || validFromMs > Date.now() || validFromMs > 0 && expiry !== void 0 && expiry > 0 && validFromMs >= expiry)) {
						setInvalidFrom(true);
						return;
					}
					onSave({
						title: title.trim() || void 0,
						description: description.trim(),
						body: draft,
						...validUntilMs === void 0 ? {} : { validUntilMs },
						...validFromMs === void 0 ? {} : { validFromMs }
					});
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [t("titleField"), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						ref: titleRef,
						name: "title",
						autoComplete: "off",
						maxLength: 80,
						value: title,
						disabled: busy,
						onChange: (e) => {
							setTitle(e.target.value);
						}
					})] }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [t("descriptionField"), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
						name: "description",
						required: true,
						maxLength: 160,
						rows: 2,
						value: description,
						disabled: busy,
						onChange: (e) => {
							setDescription(e.target.value);
						}
					})] }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [t("bodyField"), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
						name: "body",
						rows: 7,
						value: draft,
						disabled: busy,
						onChange: (e) => {
							setDraft(e.target.value);
						}
					})] }),
					effectiveTimeEditing && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [t("effectiveTimeLocal"), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							name: "effective-from",
							type: "datetime-local",
							step: "0.001",
							value: from,
							disabled: busy,
							"aria-describedby": "dam-effective-time-help",
							"aria-invalid": invalidFrom || void 0,
							onChange: (event) => {
								setFrom(event.target.value);
								setInvalidFrom(false);
							}
						})] }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							id: "dam-effective-time-help",
							className: "dam-note",
							children: t("effectiveTimeHelp")
						}),
						invalidFrom && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "dam-danger-text",
							role: "alert",
							children: t("effectiveTimeInvalid")
						})
					] }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dam-actions",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "submit",
							className: "dam-btn dam-btn-primary",
							disabled: busy || !description.trim(),
							children: t("save")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dam-btn",
							disabled: busy,
							onClick: onCancel,
							children: t("cancel")
						})]
					})
				]
			});
		}
		// src/budget.ts
		/** 新配置的整段注入上限，包括索引、写入指导和上下文外壳。 */
		const DEFAULT_MAX_BYTES = 16384;
		// src/client/MemorySettings.tsx
		const fields = {
			maxBytes: {
				label: "setMaxBytes",
				hint: "setMaxBytesHint",
				min: 1024,
				max: 65536,
				step: 512
			},
			staleAfterDays: {
				label: "setStaleDays",
				hint: "setStaleDaysHint",
				min: 0,
				max: 3650,
				step: 1
			},
			minImportance: {
				label: "setMinImportance",
				hint: "setMinImportanceHint",
				min: 0,
				max: 10,
				step: 1
			},
			autoSummarizeMaxMemories: {
				label: "setAutoSummarizeMax",
				hint: "settingsMaxHint",
				min: 1,
				max: 20,
				step: 1
			},
			proactiveMinNewLines: {
				label: "setProactiveMinLines",
				hint: "setProactiveMinLinesHint",
				min: 1,
				max: 20,
				step: 1
			},
			proactiveMaxTokens: {
				label: "setProactiveMaxTokens",
				hint: "setProactiveMaxTokensHint",
				min: 200,
				max: 8192,
				step: 100
			},
			proactiveMinConfidence: {
				label: "setProactiveMinConfidence",
				hint: "setProactiveMinConfidenceHint",
				min: 0.1,
				max: 1,
				step: 0.05
			}
		};
		const presets = [
			{
				label: "presetFocus",
				maxBytes: 4096,
				minImportance: 4
			},
			{
				label: "presetBalanced",
				maxBytes: DEFAULT_MAX_BYTES,
				minImportance: 4
			},
			{
				label: "presetCompanion",
				maxBytes: 32768,
				minImportance: 1
			}
		];
		function MemorySettings({ t, settings, busy, configSet, act }) {
			const [draft, setDraft] = (0, react.useState)({});
			const [saved, setSaved] = (0, react.useState)(false);
			const value = (key) => draft[key] ?? settings.effective[key];
			const dirty = Object.fromEntries(Object.entries(draft).filter(([key, next]) => next !== settings.effective[key]));
			const hasChanges = Object.keys(dirty).length > 0;
			const update = (change) => {
				setSaved(false);
				setDraft((previous) => ({
					...previous,
					...change
				}));
			};
			const reset = (key) => {
				setSaved(false);
				act(() => configSet({ [key]: null }), t("setSaveFailed")).then((success) => {
					if (!success) return;
					setDraft((previous) => Object.fromEntries(Object.entries(previous).filter(([field]) => field !== key)));
					setSaved(true);
				});
			};
			const [exportState, setExportState] = (0, react.useState)(null);
			const [routes, setRoutes] = (0, react.useState)(null);
			(0, react.useEffect)(() => {
				let alive = true;
				fetch("/api/auto-memory/llm.routes", { headers: { "cache-control": "no-store" } }).then((response) => response.ok ? response.json() : null).then((value) => {
					if (alive) setRoutes(value ?? { providers: [], models: {} });
				}).catch(() => {
					if (alive) setRoutes({ providers: [], models: {} });
				});
				return () => {
					alive = false;
				};
			}, []);

			const exportMemories = async (format) => {
				setExportState("busy");
				try {
					const response = await fetch("/api/auto-memory/export.bundle", {
						headers: { "cache-control": "no-store" }
					});
					if (!response.ok) throw new Error(`export.bundle HTTP ${String(response.status)}`);
					const bundle = await response.json();
					const files = Array.isArray(bundle?.files) ? bundle.files : [];
					const stamp = (/* @__PURE__ */ new Date()).toISOString().slice(0, 19).replace(/[:T]/g, "-");
					let content;
					let extension;
					let mime;
					if (format === "json") {
						content = JSON.stringify(bundle, null, 2);
						extension = "json";
						mime = "application/json";
					} else {
						const lines = [
							"# dsh-auto-memory export",
							"",
							`exported at: ${bundle?.exportedAt ?? ""}`,
							`files: ${files.length}`,
							""
						];
						for (const file of files) {
							lines.push(`## ${file.scope}${file.slug ? ` / ${file.slug}` : ""} / ${file.file}`, "", file.content ?? "", "");
						}
						content = lines.join("\n");
						extension = "md";
						mime = "text/markdown";
					}
					const blob = new Blob([content], { type: `${mime};charset=utf-8` });
					const url = URL.createObjectURL(blob);
					const link = document.createElement("a");
					link.href = url;
					link.download = `dsh-memory-${stamp}.${extension}`;
					document.body.appendChild(link);
					link.click();
					link.remove();
					setTimeout(() => URL.revokeObjectURL(url), 2e3);
					setExportState("done");
				} catch {
					setExportState("failed");
				}
			};

			const source = (key, name) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dam-setting-source",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(settings.sources[key] === "override" ? "overrideValue" : "defaultProfile") }), settings.sources[key] === "override" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "dam-text-action",
					disabled: busy,
					onClick: () => {
						reset(key);
					},
					children: t("resetSetting", { name })
				})]
			});
			const text = (key, id, labelKey) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dam-setting-row",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dam-setting-copy",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
						htmlFor: id,
						children: t(labelKey)
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						id: `${id}-note`,
						className: "dam-note",
						children: t(`${labelKey}Hint`)
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dam-setting-field",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						id,
						name: key,
						type: "text",
						value: String(value(key) ?? ""),
						disabled: busy,
						"aria-describedby": `${id}-note`,
						onChange: (event) => {
							update({ [key]: event.target.value });
						}
					}), source(key, t(labelKey))]
				})]
			});
			const routeProviders = Array.isArray(routes?.providers) ? routes.providers : [];
			const routeModels = routes?.models ?? {};
			const providerValue = String(value("proactiveProvider") ?? "");
			const modelValue = String(value("proactiveModel") ?? "");
			const providerChoices = [{ value: "", label: t("llmFollowSession") }, ...Array.from(new Set([...routeProviders, providerValue].filter((entry) => entry.length > 0))).map((provider) => ({
				value: provider,
				label: provider
			}))];
			const modelChoices = [{ value: "", label: t("llmFollowSession") }, ...Array.from(new Set([...(Array.isArray(routeModels[providerValue]) ? routeModels[providerValue] : []), modelValue].filter((entry) => entry.length > 0))).map((model) => ({
				value: model,
				label: model
			}))];
			const select = (key, id, labelKey, options) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dam-setting-row",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dam-setting-copy",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
						htmlFor: id,
						children: t(labelKey)
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						id: `${id}-note`,
						className: "dam-note",
						children: t(`${labelKey}Hint`)
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dam-setting-field",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
						id,
						name: key,
						className: "dam-select",
						"aria-describedby": `${id}-note`,
						value: String(value(key) ?? ""),
						disabled: busy,
						onChange: (event) => {
							update({ [key]: event.target.value });
						},
						children: options.map((option) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
							value: option.value,
							children: option.label
						}, `${key}-${option.value}`))
					}), source(key, t(labelKey))]
				})]
			});
			const numeric = (key) => {
				if (settings.effective[key] === void 0) return null;
				const field = fields[key];
				const current = Number(value(key));
				const output = key === "maxBytes" ? formatBytes(current) : key === "staleAfterDays" ? current === 0 ? t("settingOff") : t("settingDays", { n: current }) : key === "minImportance" && current === 0 ? t("settingOff") : key === "proactiveMinConfidence" ? `${Math.round(current * 100)}%` : current;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dam-setting-row",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dam-setting-copy",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
							htmlFor: `dam-setting-${key}`,
							children: t(field.label)
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							id: `dam-setting-note-${key}`,
							className: "dam-note",
							children: t(field.hint)
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dam-setting-field",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dam-range",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "range",
								id: `dam-setting-${key}`,
								name: key,
								"aria-describedby": `dam-setting-note-${key}`,
								min: field.min,
								max: field.max,
								step: field.step,
								value: current,
								disabled: busy,
								onChange: (event) => {
									update({ [key]: Number(event.target.value) });
								}
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("output", {
								htmlFor: `dam-setting-${key}`,
								children: output
							})]
						}), source(key, t(field.label))]
					})]
				});
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				className: "dam-settings-form",
				onSubmit: (event) => {
					event.preventDefault();
					if (!hasChanges || busy) return;
					setSaved(false);
					act(() => configSet(dirty), t("setSaveFailed")).then((success) => {
						if (success) {
							setDraft({});
							setSaved(true);
						}
					});
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "dam-surface",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
								className: "dam-section-head",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("settingsBudget") })
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "dam-preset-group",
								role: "group",
								"aria-label": t("presetLabel"),
								children: presets.map((preset) => {
									const selected = value("maxBytes") === preset.maxBytes && value("minImportance") === preset.minImportance;
									return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										className: "dam-preset",
										"aria-pressed": selected,
										disabled: busy,
										onClick: () => {
											update({
												maxBytes: preset.maxBytes,
												minImportance: preset.minImportance
											});
										},
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t(preset.label) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: formatBytes(preset.maxBytes) })]
									}, preset.label);
								})
							}),
							numeric("maxBytes"),
							numeric("staleAfterDays")
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "dam-surface",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
								className: "dam-section-head",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("settingsProactive") })
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dam-setting-row",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dam-setting-copy",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: "dam-setting-proactive",
										children: t("setProactive")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "dam-note",
										id: "dam-proactive-hint",
										children: t("setProactiveHint")
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dam-setting-field",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										id: "dam-setting-proactive",
										name: "proactive",
										className: "dam-check",
										type: "checkbox",
										role: "switch",
										checked: value("proactive") === true,
										disabled: busy,
										"aria-describedby": "dam-proactive-hint",
										onChange: (event) => {
											update({ proactive: event.target.checked });
										}
									}), source("proactive", t("setProactive"))]
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dam-setting-row",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dam-setting-copy",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: "dam-setting-proactiveMode",
										children: t("setProactiveMode")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "dam-note",
										id: "dam-proactive-mode-hint",
										children: t("setProactiveModeHint")
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dam-setting-field",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
										id: "dam-setting-proactiveMode",
										name: "proactiveMode",
										className: "dam-select",
										"aria-describedby": "dam-proactive-mode-hint",
										value: String(value("proactiveMode") ?? "hybrid"),
										disabled: busy,
										onChange: (event) => {
											update({ proactiveMode: event.target.value });
										},
										children: ["hybrid", "ask", "auto"].map((mode) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: mode,
											children: t(`proactiveMode_${mode}`)
										}, mode))
									}), source("proactiveMode", t("setProactiveMode"))]
								})]
							}),
							numeric("proactiveMinNewLines"),
							numeric("proactiveMaxTokens"),
							numeric("proactiveMinConfidence"),
							select("proactiveProvider", "dam-setting-proactiveProvider", "setProactiveProvider", providerChoices),
							select("proactiveModel", "dam-setting-proactiveModel", "setProactiveModel", modelChoices)
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "dam-surface",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
								className: "dam-section-head",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("settingsConsolidation") })
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dam-setting-row",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dam-setting-copy",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										htmlFor: "dam-setting-autoSummarize",
										children: t("setAutoSummarize")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: "dam-note",
										id: "dam-auto-hint",
										children: t("settingsAutoHint")
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dam-setting-field",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										id: "dam-setting-autoSummarize",
										name: "autoSummarize",
										className: "dam-check",
										type: "checkbox",
										role: "switch",
										checked: value("autoSummarize") === true,
										disabled: busy,
										"aria-describedby": "dam-auto-hint",
										onChange: (event) => {
											update({ autoSummarize: event.target.checked });
										}
									}), source("autoSummarize", t("setAutoSummarize"))]
								})]
							}),
							numeric("minImportance"),
							numeric("autoSummarizeMaxMemories")
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: "dam-surface dam-export-surface",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
								className: "dam-section-head",
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("exportAllTitle") })
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "dam-note",
								children: t("exportAllHint")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dam-export-actions",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "dam-btn",
										disabled: busy || exportState === "busy",
										onClick: () => {
											void exportMemories("md");
										},
										children: t("exportAllMarkdown")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "dam-btn",
										disabled: busy || exportState === "busy",
										onClick: () => {
											void exportMemories("json");
										},
										children: t("exportAllJson")
									}),
									exportState === "done" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dam-note",
										role: "status",
										children: t("exportAllDone")
									}),
									exportState === "failed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dam-note",
										role: "alert",
										children: t("exportAllFailed")
									})
								]
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dam-settings-actions",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "submit",
								className: "dam-btn dam-btn-primary",
								disabled: busy || !hasChanges,
								children: t("setSave")
							}),
							hasChanges && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dam-note dam-settings-draft",
								children: t("settingsDraft")
							}),
							saved && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: "dam-note",
								role: "status",
								children: t("setSaved")
							})
						]
					})
				]
			});
		}
		// src/client/SessionMemoryControl.tsx
		const modes = [
			[
				"default",
				"sessionModeDefault",
				"sessionModeDefaultHelp"
			],
			[
				"workspace",
				"sessionModeWorkspace",
				"sessionModeWorkspaceHelp"
			],
			[
				"off",
				"sessionModeOff",
				"sessionModeOffHelp"
			]
		];
		function SessionMemoryControl({ t, sessions, getMode, setMode }) {
			const [open, setOpen] = (0, react.useState)(false);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: "dam-btn dam-reference-button",
				"aria-haspopup": "dialog",
				onClick: () => setOpen(true),
				children: t("sessionModeTitle")
			}), open && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PanelDialog, {
				t,
				title: t("sessionModeTitle"),
				onClose: () => setOpen(false),
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionMemoryForm, {
					t,
					sessions: sessions(),
					getMode,
					setMode
				})
			})] });
		}
		function SessionMemoryForm({ t, sessions, getMode, setMode }) {
			const [sessionId, setSessionId] = (0, react.useState)("");
			const [current, setCurrent] = (0, react.useState)(null);
			const [draft, setDraft] = (0, react.useState)("default");
			const [busy, setBusy] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(null);
			const [saved, setSaved] = (0, react.useState)(false);
			(0, react.useEffect)(() => {
				if (!sessionId) return;
				const request = new AbortController();
				getMode(sessionId, request.signal).then((value) => {
					if (request.signal.aborted) return;
					setCurrent(value);
					setDraft(value.mode);
				}).catch(() => {
					if (!request.signal.aborted) setError("load");
				});
				return () => request.abort();
			}, [getMode, sessionId]);
			async function apply() {
				if (busy || !current?.editable || draft === current.mode) return;
				setBusy(true);
				setSaved(false);
				setError(null);
				try {
					const response = await setMode(sessionId, draft);
					if (response.status === 409) {
						const value = await getMode(sessionId, AbortSignal.timeout(5e3));
						setCurrent(value);
						setDraft(value.mode);
						return;
					}
					if (!response.ok) throw new Error(String(response.status));
					const value = await response.json();
					setCurrent(value);
					setDraft(value.mode);
					setSaved(true);
				} catch {
					setError("save");
				} finally {
					setBusy(false);
				}
			}
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				className: "dam-reference-form",
				onSubmit: (event) => {
					event.preventDefault();
					apply();
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dam-note",
						children: t("sessionModeHelp")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						className: "dam-session-memory-picker",
						children: [t("referenceReceiver"), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
							className: "dam-select",
							value: sessionId,
							disabled: busy || sessions.length === 0,
							onChange: (event) => {
								setError(null);
								setSaved(false);
								setCurrent(null);
								setSessionId(event.target.value);
							},
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
								value: "",
								children: t("referenceSelectSession")
							}), sessions.map((session) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("option", {
								value: session.id,
								children: [
									session.title ? `${session.title} · ` : "",
									session.cwd,
									" · ",
									session.id.slice(-8)
								]
							}, session.id))]
						})]
					}),
					sessionId && current === null && error === null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dam-note",
						role: "status",
						children: t("loading")
					}),
					current !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("fieldset", {
						className: "dam-session-memory-modes",
						disabled: busy || !current.editable,
						"aria-label": t("sessionModeTitle"),
						children: modes.map(([value, label, help]) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "radio",
							name: "dam-session-mode",
							value,
							checked: draft === value,
							onChange: () => {
								setDraft(value);
								setSaved(false);
							}
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [t(label), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", {
							className: "dam-note",
							children: t(help)
						})] })] }, value))
					}), current.editable ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dam-actions",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "submit",
							className: "dam-btn dam-btn-primary",
							disabled: busy || draft === current.mode,
							children: t("save")
						}), saved && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "dam-note",
							role: "status",
							children: t("sessionModeSaved")
						})]
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dam-note",
						role: "status",
						children: t("sessionModeLocked")
					})] }),
					error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dam-danger-text",
						role: "alert",
						children: t(error === "load" ? "sessionModeOpenRequired" : "sessionModeSaveFailed")
					})
				]
			});
		}
		// src/client/MemoryPage.tsx
		const tabs = [
			["library", "libraryTab"],
			["activity", "activityTab"],
			["settings", "settingsTitle"]
		];
		function MemoryPage({ t, list, adoptLegacy, referenceSessions, getWorktreeReference, setWorktreeReference, getSessionMemoryMode, setSessionMemoryMode, search, read, write, del, currentCwd, importScan, importApply, auditStats, healthReport, exportAgents, configGet, configSet, dreamProposals, dreamApply }) {
			const [data, setData] = (0, react.useState)(null);
			const [stats, setStats] = (0, react.useState)(null);
			const [settings, setSettings] = (0, react.useState)(null);
			const [tab, setTab] = (0, react.useState)("library");
			const [target, setTarget] = (0, react.useState)(null);
			const [error, setError] = (0, react.useState)(false);
			const [busy, setBusy] = (0, react.useState)(false);
			const [refreshing, setRefreshing] = (0, react.useState)(true);
			const [editing, setEditing] = (0, react.useState)(false);
			const [importOpen, setImportOpen] = (0, react.useState)(false);
			const [notice, setNotice] = (0, react.useState)(null);
			const rootRef = (0, react.useRef)(null);
			const refreshId = (0, react.useRef)(0);
			const busyRef = (0, react.useRef)(false);
			const load = (0, react.useCallback)(async () => {
				const revision = ++refreshId.current;
				const workspaceCwd = currentCwd();
				const isCurrent = () => refreshId.current === revision;
				setRefreshing(true);
				await Promise.allSettled([
					list().then((library) => {
						if (!isCurrent()) return;
						setData({
							groups: library.groups,
							budget: library.maxBytes,
							netBudget: library.budgetBytes ?? library.maxBytes,
							importCount: library.claudeImportPending ?? 0,
							workspaceCwd,
							revision,
							effectiveTimeEditing: library.effectiveTimeEditing === true,
							sessionMemoryModes: library.sessionMemoryModes === true,
							worktreeReferences: library.worktreeReferences === true,
							legacyProject: library.legacyProject ?? null
						});
						setError(false);
					}).catch(() => {
						if (isCurrent()) setError(true);
					}),
					auditStats().then((audit) => {
						if (isCurrent()) setStats(audit);
					}),
					configGet().then((config) => {
						if (isCurrent()) setSettings(config);
					})
				]);
				if (isCurrent()) setRefreshing(false);
			}, [
				list,
				currentCwd,
				auditStats,
				configGet
			]);
			(0, react.useEffect)(() => {
				load();
				return () => {
					refreshId.current++;
				};
			}, [load]);
			(0, react.useEffect)(() => {
				rootRef.current?.scrollTo({ top: 0 });
			}, [tab]);
			const act = async (request, failure = t("saveFailed")) => {
				if (busyRef.current) return false;
				busyRef.current = true;
				setBusy(true);
				setNotice(null);
				try {
					const response = await request();
					if (!response.ok) throw new Error(String(response.status));
					await load();
					return true;
				} catch {
					setNotice({
						text: failure,
						error: true
					});
					return false;
				} finally {
					busyRef.current = false;
					setBusy(false);
				}
			};
			const find = (target) => {
				const candidates = (data?.groups ?? []).filter((group) => group.scope === target.scope && (target.slug === void 0 || group.slug === target.slug)).flatMap((group) => group.memories.filter((memory) => memory.name === target.name).map((memory) => ({
					group,
					memory
				})));
				return candidates.length === 1 ? candidates[0] : null;
			};
			const locate = (record) => {
				if (editing) {
					setTab("library");
					setNotice({ text: t("keepEditing") });
					return;
				}
				const entry = find(record);
				if (!entry) return;
				setTarget(entry);
				setTab("library");
				rootRef.current?.scrollTo({ top: 0 });
			};
			const canRenew = (record) => {
				const entry = find(record);
				return entry?.group.scope === "user" || entry?.group.current === true && data?.workspaceCwd !== void 0;
			};
			const renew = async (record) => {
				const entry = find(record);
				if (!entry || !canRenew(record)) return;
				const { group, memory } = entry;
				const key = {
					name: memory.name,
					scope: group.scope,
					cwd: group.scope === "project" ? data?.workspaceCwd : void 0
				};
				await act(async () => write({
					...key,
					title: memory.title,
					description: memory.description,
					type: memory.type,
					body: (await read(key)).body,
					pinned: memory.pinned,
					disabled: memory.disabled,
					status: memory.status,
					validUntilMs: Date.now() + 7776e6
				}), t("renewFailed"));
			};
			const copyLegacy = async (cwd, slug) => {
				if (currentCwd() !== cwd || editing) return;
				let result;
				if (await act(async () => {
					const response = await adoptLegacy(cwd, slug);
					if (response.ok) result = await response.json();
					return response;
				}, t("legacyAdoptFailed")) && result !== void 0) setNotice({ text: t("legacyAdopted", {
					copied: result.copied,
					conflicts: result.conflicts.length,
					skipped: result.skipped
				}) });
			};
			const queue = data?.groups.filter((group) => !group.legacy).flatMap((group) => group.memories.filter((memory) => memory.status === "candidate" || memory.status === "disputed").map((memory) => ({
				group,
				memory
			}))) ?? [];
			const copy = () => {
				exportAgents().then((result) => navigator.clipboard.writeText(result.content)).then(() => {
					setNotice({ text: t("exportDone") });
				}).catch(() => {
					setNotice({
						text: t("exportFailed"),
						error: true
					});
				});
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dam-root",
				ref: rootRef,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dam-shell",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
							className: "dam-header",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h1", { children: t("title") }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dam-header-actions",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: "dam-icon-btn",
										title: t("refresh"),
										"aria-label": t("refresh"),
										disabled: busy || refreshing,
										onClick: () => {
											setNotice(null);
											load();
										},
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, { name: "refresh" })
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										className: "dam-btn dam-btn-quiet",
										title: t("exportTip"),
										disabled: busy,
										onClick: copy,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
											name: "upload",
											size: 15
										}), t("exportShort")]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										className: "dam-btn",
										disabled: busy || editing,
										onClick: () => {
											setImportOpen(true);
										},
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
												name: "download",
												size: 15
											}),
											t("importShort"),
											data !== null && data.importCount > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "dam-action-count",
												title: t("importHint", { n: data.importCount }),
												children: data.importCount
											})
										]
									})
								]
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("nav", {
							className: "dam-tabs",
							role: "tablist",
							"aria-label": t("panel"),
							children: tabs.map(([key, label], index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								className: "dam-tab",
								id: `dam-tab-${key}`,
								role: "tab",
								"aria-selected": tab === key,
								"aria-controls": `dam-pane-${key}`,
								tabIndex: tab === key ? 0 : -1,
								onClick: () => {
									setNotice(null);
									setTab(key);
								},
								onKeyDown: (event) => {
									const length = tabs.length;
									const next = event.key === "ArrowRight" ? (index + 1) % length : event.key === "ArrowLeft" ? (index + length - 1) % length : event.key === "Home" ? 0 : event.key === "End" ? length - 1 : null;
									if (next === null) return;
									event.preventDefault();
									const nextTab = tabs[next][0];
									setNotice(null);
									setTab(nextTab);
									document.getElementById(`dam-tab-${nextTab}`)?.focus();
								},
								children: [t(label), key === "maintenance" && queue.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dam-tab-count",
									children: queue.length
								})]
							}, key))
						}),
						notice && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dam-notice",
							role: notice.error ? "alert" : "status",
							"data-error": notice.error ? "true" : void 0,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: notice.text }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dam-icon-btn",
								"aria-label": t("dismissAction"),
								onClick: () => {
									setNotice(null);
								},
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
									name: "close",
									size: 14
								})
							})]
						}),
						error && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dam-notice",
							role: "alert",
							"data-error": "true",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("error") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dam-btn",
								disabled: refreshing,
								onClick: () => {
									load();
								},
								children: t("retry")
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
							className: "dam-pane",
							id: "dam-pane-library",
							"aria-labelledby": "dam-tab-library",
							role: "tabpanel",
							hidden: tab !== "library",
							children: data === null ? refreshing && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "dam-note",
								role: "status",
								children: t("loading")
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(IndexBudget, {
									t,
									data
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dam-library-utilities",
									children: [
										data.legacyProject?.state === "available" && data.workspaceCwd && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(LegacyAdoption, {
											t,
											cwd: data.workspaceCwd,
											slug: data.legacyProject.slug,
											disabled: busy || editing,
											onCopy: copyLegacy
										}, data.workspaceCwd),
										data.sessionMemoryModes && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionMemoryControl, {
											t,
											sessions: referenceSessions,
											getMode: getSessionMemoryMode,
											setMode: setSessionMemoryMode
										}),
									]
								}),
								data.legacyProject?.state === "claimed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: "dam-note",
									children: t("legacyClaimed")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(MemoryLibrary, {
									t,
									groups: data.groups,
									workspaceCwd: data.workspaceCwd,
									revision: data.revision,
									active: tab === "library",
									busy,
									target,
									effectiveTimeEditing: data.effectiveTimeEditing,
									search,
									read,
									write,
									del,
									act,
									onImport: () => {
										if (!editing && !busy) setImportOpen(true);
									},
									onEditing: setEditing
								})
							] })
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
							className: "dam-pane",
							id: "dam-pane-activity",
							"aria-labelledby": "dam-tab-activity",
							role: "tabpanel",
							hidden: tab !== "activity",
							children: stats === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "dam-note",
								role: "status",
								children: t(refreshing ? "loading" : "actionUnavailable")
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MemoryActivity, {
								t,
								stats,
								groups: data?.groups ?? [],
								budget: data?.budget ?? 0,
								active: tab === "activity",
								loadWorkspace: auditStats,
								onLocate: locate,
								canLocate: (target) => find(target) !== null
							})
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("section", {
							className: "dam-pane",
							id: "dam-pane-settings",
							"aria-labelledby": "dam-tab-settings",
							role: "tabpanel",
							hidden: tab !== "settings",
							children: settings === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "dam-note",
								role: "status",
								children: t(refreshing ? "loading" : "actionUnavailable")
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(MemorySettings, {
								t,
								settings,
								busy,
								configSet,
								act
							})
						}),
						importOpen && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ClaudeImport, {
							t,
							scan: importScan,
							apply: importApply,
							reload: load,
							onClose: () => {
								setImportOpen(false);
							}
						})
					]
				})
			});
		}
		function IndexBudget({ t, data }) {
			const [open, setOpen] = (0, react.useState)(false);
			const groups = data.groups.filter((group) => (group.current || group.scope === "user") && group.indexBytes > 0);
			const size = groups.reduce((sum, group) => sum + group.indexBytes, 0);
			const fixed = size === 0 ? 0 : Math.max(0, data.budget - data.netBudget);
			const over = Math.max(0, size + fixed - data.budget);
			const budget = Math.max(1, data.budget);
			const fixedPct = Math.min(100, fixed * 100 / budget);
			const contentPct = Math.min(100 - fixedPct, size * 100 / budget);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: "dam-index-usage",
				"aria-haspopup": "dialog",
				onClick: () => setOpen(true),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dam-index-label",
						children: t("indexEstimate")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "dam-index-meter",
						"aria-hidden": "true",
						"data-over": over > 0 ? "true" : void 0,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", { style: { width: `${contentPct}%` } }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", { style: { width: `${fixedPct}%` } })]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "dam-index-size",
						children: [
							formatBytes(size + fixed),
							" / ",
							formatBytes(data.budget)
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Icon, {
						name: "chevron",
						size: 14
					})
				]
			}), open && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PanelDialog, {
				t,
				title: t("indexEstimate"),
				wide: true,
				onClose: () => setOpen(false),
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dam-index-body",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "dam-note",
							children: t("indexNote")
						}),
						groups.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "dam-note",
							children: t("indexNoRows")
						}),
						over > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "dam-danger-text",
							children: t("overBudget", { bytes: formatBytes(over) })
						}),
						fixed > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
							className: "dam-note",
							children: [
								t("fixedAllowance"),
								" ",
								formatBytes(fixed)
							]
						}),
						groups.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IndexContents, {
							t,
							groups,
							workspaceCwd: data.workspaceCwd
						})
					]
				})
			})] });
		}
		function IndexContents({ t, groups, workspaceCwd }) {
			const [selectedKey, setSelectedKey] = (0, react.useState)(null);
			const selected = groups.find((group) => group.key === selectedKey) ?? groups[0];
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dam-split dam-index-split",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dam-split-nav",
					role: "group",
					"aria-label": t("scopeFilter"),
					children: groups.map((group) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						className: "dam-split-option",
						"aria-pressed": group.key === selected.key,
						onClick: () => setSelectedKey(group.key),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: groupName(group, workspaceCwd, t) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dam-index-size",
							children: formatBytes(group.indexBytes)
						})]
					}, group.key))
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("pre", {
					className: "dam-body dam-index-preview",
					tabIndex: 0,
					"aria-label": t("indexPreview"),
					children: selected.indexText ?? "—"
				}, selected.key)]
			});
		}
		function LegacyAdoption({ t, cwd, slug, disabled, onCopy }) {
			const [open, setOpen] = (0, react.useState)(false);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: "dam-btn dam-legacy-button",
				"aria-haspopup": "dialog",
				disabled,
				onClick: () => setOpen(true),
				children: t("legacyAdoptReview")
			}), open && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PanelDialog, {
				t,
				title: t("legacyAdoptReview"),
				onClose: () => setOpen(false),
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dam-index-body",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dam-note",
						children: t("legacyAdoptDetails", {
							cwd,
							slug
						})
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "dam-btn dam-btn-primary",
						disabled,
						onClick: () => {
							setOpen(false);
							onCopy(cwd, slug);
						},
						children: t("legacyAdoptConfirm")
					})]
				})
			})] });
		}
		// src/client/panel-style.ts
		/** 页面与面板底色沿用 DSH，记忆类型、状态和图表使用独立强调色。 */
		const PANEL_CSS = `
.dam-root {
  --dam-bg: var(--dsw-alias-bg-base, #f8f9fb);
  --dam-surface: var(--dsw-alias-bg-layer-1, #fff);
  --dam-soft: var(--dsw-alias-bg-layer-2, #eff2f6);
  --dam-ink: var(--dsw-alias-label-primary, #17222f);
  --dam-muted: var(--dsw-alias-label-secondary, #536174);
  --dam-line: var(--dsw-alias-border-l1, #dce2ea);
  --dam-line-strong: var(--dsw-alias-border-l2, #bfc9d6);
  --dam-accent: var(--dsw-alias-brand-primary, #315fb3);
  --dam-warn: var(--dsw-alias-state-warn-primary, #b17227);
  --dam-danger: var(--dsw-alias-state-error-primary, #bc4044);
  --dam-hover: var(--dsw-alias-interactive-bg-hover, #edf1f7);
  --dam-selected: color-mix(in srgb, var(--dam-surface) 88%, var(--dam-accent));
  --dam-green: #21654e;
  --dam-on-green: #fff;
  --dam-blue: #2e5a83;
  --dam-on-blue: #fff;
  --dam-plum: #6e4887;
  --dam-on-plum: #fff;
  --dam-clay: #963f31;
  --dam-gold: #815016;
  --dam-chart-fill: #4b7b96;
  --dam-chart-cut: #b4583e;
  color: var(--dam-ink);
  width: 100%;
  height: 100%;
  overflow: auto;
  container-type: inline-size;
  scrollbar-width: thin;
}
:where(body[data-ds-dark-theme]) .dam-root {
  --dam-green: #8cd7b4;
  --dam-on-green: #17352a;
  --dam-blue: #a3c7eb;
  --dam-on-blue: #172c42;
  --dam-plum: #d0b1e7;
  --dam-on-plum: #271631;
  --dam-clay: #f4a391;
  --dam-gold: #efc385;
  --dam-chart-fill: #6d9db9;
  --dam-chart-cut: #df8a70;
}
.dam-root *, .dam-root *::before, .dam-root *::after { box-sizing: border-box; }
.dam-shell {
  width: 100%;
  max-width: 1300px;
  padding: 28px clamp(14px, 3.1cqi, 42px) 36px;
  margin-inline: auto;
  font-size: 13px;
  line-height: 1.55;
}
.dam-shell h1, .dam-shell h2, .dam-shell h3, .dam-shell h4, .dam-shell p { margin: 0; }
.dam-shell h1 { font-size: 27px; line-height: 1.24; font-weight: 650; letter-spacing: -0.02em; }
.dam-shell h2 { font-size: 16px; line-height: 1.4; font-weight: 620; }
.dam-shell h3 { font-size: 13px; line-height: 1.45; font-weight: 620; }
.dam-shell h4 { font-size: 12px; line-height: 1.45; font-weight: 620; }
.dam-shell :is(button, input, textarea, select) { font: inherit; }
.dam-shell :is(button, a, input, textarea, select, [tabindex="0"]):focus-visible {
  outline: 2px solid var(--dam-accent);
  outline-offset: 2px;
}
.dam-shell button { cursor: pointer; touch-action: manipulation; }
.dam-shell button:disabled { cursor: default; opacity: .5; }
.dam-shell [hidden] { display: none !important; }
.dam-shell svg { flex: none; }
.dam-note { color: var(--dam-muted); font-size: 12px; overflow-wrap: anywhere; }
.dam-ellipsize { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dam-danger-text { color: var(--dam-danger) !important; }
.dam-pane { min-width: 0; padding-top: 18px; }
.dam-header, .dam-section-head, .dam-event-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.dam-header { min-height: 42px; flex-wrap: wrap; }
.dam-header-actions, .dam-actions { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.dam-btn, .dam-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  padding: 5px 10px;
  border: 1px solid var(--dam-line-strong);
  border-radius: 6px;
  background: var(--dam-surface);
  color: var(--dam-ink);
  white-space: nowrap;
}
.dam-icon-btn { width: 34px; padding: 0; background: transparent; border-color: transparent; color: var(--dam-muted); }
.dam-btn:not(:disabled):hover, .dam-icon-btn:not(:disabled):hover { background: var(--dam-hover); }
.dam-btn-quiet { background: transparent; border-color: transparent; }
.dam-btn-primary {
  background: var(--dam-accent);
  border-color: var(--dam-accent);
  color: var(--dsw-alias-label-inverse, #fff);
  font-weight: 600;
}
.dam-btn-primary:not(:disabled):hover { background: color-mix(in srgb, var(--dam-accent) 89%, var(--dam-ink)); }
.dam-btn-danger { color: var(--dam-danger); border-color: color-mix(in srgb, var(--dam-danger) 55%, var(--dam-line)); }
.dam-btn-danger:not(:disabled):hover { background: color-mix(in srgb, var(--dam-danger) 10%, var(--dam-surface)); }
.dam-text-action {
  border: 0;
  padding: 1px 0;
  background: transparent;
  color: var(--dam-accent);
  text-align: left;
  text-decoration: underline;
  text-underline-offset: 3px;
  overflow-wrap: anywhere;
}
.dam-action-count, .dam-tab-count, .dam-list-count {
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  min-width: 18px;
  text-align: center;
  padding-inline: 4px;
  border-radius: 4px;
  color: var(--dam-muted);
  background: var(--dam-soft);
}
.dam-tabs {
  display: flex;
  gap: 20px;
  border-bottom: 1px solid var(--dam-line-strong);
  margin-top: 13px;
  overflow-x: auto;
  scrollbar-width: thin;
}
.dam-tab {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 41px;
  padding: 0 4px;
  white-space: nowrap;
  color: var(--dam-muted);
  background: transparent;
  border: 0;
  border-bottom: 2px solid transparent;
}
#dam-tab-library { --dam-tab-ink: var(--dam-green); }
#dam-tab-activity { --dam-tab-ink: var(--dam-blue); }
#dam-tab-maintenance { --dam-tab-ink: var(--dam-clay); }
#dam-tab-settings { --dam-tab-ink: var(--dam-plum); }
.dam-tab:is(:hover, [aria-selected="true"]) { color: var(--dam-tab-ink, var(--dam-ink)); }
.dam-tab[aria-selected="true"] { border-bottom-color: var(--dam-tab-ink, var(--dam-accent)); font-weight: 620; }
.dam-tab-count { color: var(--dam-clay); }
.dam-tab:focus-visible { outline-offset: -3px; }
.dam-notice {
  margin-top: 12px;
  padding: 3px 6px 3px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border: 1px solid var(--dam-line);
  border-radius: 6px;
  overflow-wrap: anywhere;
  background: var(--dam-surface);
}
.dam-notice[data-error] { border-inline-start: 3px solid var(--dam-danger); }
.dam-library-tools { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
.dam-shell .dam-search-status { margin-bottom: 10px; }
.dam-search {
  flex: 1 1 250px;
  min-width: 0;
  min-height: 36px;
  display: flex;
  align-items: center;
  gap: 9px;
  padding-inline: 11px 4px;
  border: 1px solid var(--dam-line-strong);
  border-radius: 6px;
  color: var(--dam-muted);
  background: var(--dam-surface);
}
.dam-search:focus-within { border-color: var(--dam-accent); }
.dam-search input {
  min-width: 0;
  flex: 1;
  height: 34px;
  background: transparent;
  color: var(--dam-ink);
  border: 0;
  padding: 0;
}
.dam-search input::placeholder { color: var(--dam-muted); }
.dam-search input::-webkit-search-cancel-button { appearance: none; }
.dam-search .dam-icon-btn { min-height: 28px; width: 28px; }
.dam-event-timeline { margin: 0 0 12px; }
.dam-event-timeline h3 { margin: 0 0 7px; font-size: 13px; color: var(--dam-ink); }
.dam-event-months { display: flex; flex-wrap: wrap; gap: 6px; }
.dam-event-month { position: relative; overflow: hidden; padding-bottom: 6px; font-variant-numeric: tabular-nums; }
.dam-event-month[aria-pressed="true"] { color: var(--dam-ink); border-color: var(--dam-plum); background: var(--dam-selected); }
.dam-event-month-bar { position: absolute; inset: auto auto 0 0; height: 3px; background: var(--dam-plum); pointer-events: none; }
.dam-filters { display: flex; flex-wrap: wrap; gap: 7px; min-width: 0; }
.dam-select {
  min-height: 36px;
  max-width: min(100%, 190px);
  padding: 4px 8px;
  background: var(--dam-surface);
  border: 1px solid var(--dam-line-strong);
  border-radius: 6px;
  color: var(--dam-ink);
  text-overflow: ellipsis;
}
.dam-library-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.19fr) minmax(300px, 1fr);
  align-items: start;
  min-height: 405px;
  background: var(--dam-surface);
  border: 1px solid var(--dam-line-strong);
  border-radius: 8px;
}
.dam-record-list { align-self: stretch; min-width: 0; border-inline-end: 1px solid var(--dam-line); }
.dam-record-columns, .dam-record {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 84px 42px;
  align-items: center;
  gap: 12px;
  padding-inline: 14px;
  text-align: left;
}
.dam-record-columns {
  min-height: 40px;
  color: var(--dam-muted);
  font-size: 12px;
  border-block-end: 1px solid var(--dam-line);
}
.dam-record-columns div { display: flex; align-items: baseline; flex-wrap: wrap; column-gap: 9px; }
.dam-record-columns > :last-child { text-align: right; }
.dam-record-group-head {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 36px;
  padding: 5px 14px;
  background: var(--dam-soft);
  color: var(--dam-ink);
  border-block-end: 1px solid var(--dam-line);
}
.dam-record-group-head svg { color: var(--dam-blue); }
.dam-record-group-head[data-scope="current"] svg { color: var(--dam-green); }
.dam-record-group-head[data-scope="user"] svg { color: var(--dam-plum); }
.dam-group-caption { color: var(--dam-muted); }
.dam-group-caption { white-space: nowrap; font-size: 11px; font-weight: 400; }
.dam-records, .dam-review-list { list-style: none; padding: 0; margin: 0; }
.dam-records li { content-visibility: auto; contain-intrinsic-block-size: auto 57px; }
.dam-record {
  position: relative;
  width: 100%;
  min-height: 57px;
  padding-block: 7px;
  color: var(--dam-ink);
  background: transparent;
  border: 0;
  border-block-end: 1px solid var(--dam-line);
  border-radius: 0;
}
:is(.dam-record, .dam-inspector-kind)[data-kind="project"] { --dam-kind-ink: var(--dam-green); }
:is(.dam-record, .dam-inspector-kind)[data-kind="user"] { --dam-kind-ink: var(--dam-plum); }
:is(.dam-record, .dam-inspector-kind)[data-kind="feedback"] { --dam-kind-ink: var(--dam-clay); }
:is(.dam-record, .dam-inspector-kind)[data-kind="reference"] { --dam-kind-ink: var(--dam-blue); }
.dam-record:not(:disabled):hover { background: var(--dam-hover); }
.dam-record[aria-current="true"] { background: var(--dam-selected); box-shadow: inset 2px 0 var(--dam-kind-ink, var(--dam-accent)); }
.dam-record:focus-visible { outline-offset: -3px; }
.dam-record-main { min-width: 0; }
.dam-record-title, .dam-record-summary { display: flex; align-items: center; gap: 7px; min-width: 0; }
.dam-record-title { font-size: 13px; font-weight: 610; }
.dam-record-title svg { color: var(--dam-muted); }
.dam-record-summary { margin-top: 1px; color: var(--dam-muted); font-size: 11.5px; }
.dam-record-kind, .dam-inspector-kind {
  flex: none;
  padding-inline: 4px;
  border-radius: 3px;
  color: var(--dam-kind-ink, var(--dam-muted));
  background: color-mix(in srgb, currentColor 9%, transparent);
  font-weight: 600;
}
.dam-record-reads, .dam-index-size { color: var(--dam-muted); font-variant-numeric: tabular-nums; }
.dam-record-reads { text-align: right; }
:is(.dam-state, .dam-evidence-box)[data-state="candidate"], .dam-state[data-state="expired"] { --dam-state-ink: var(--dam-gold); }
:is(.dam-state, .dam-evidence-box)[data-state="disputed"] { --dam-state-ink: var(--dam-clay); }
:is(.dam-state, .dam-evidence-box)[data-state="verified"] { --dam-state-ink: var(--dam-green); }
.dam-state[data-state="superseded"] { --dam-state-ink: var(--dam-plum); }
.dam-state { display: inline-flex; align-items: baseline; gap: 6px; color: var(--dam-state-ink, var(--dam-muted)); font-size: 12px; white-space: nowrap; }
.dam-state::before { content: ''; width: 6px; height: 6px; flex: none; border-radius: 50%; background: var(--dam-state-ink, var(--dam-line-strong)); align-self: center; }
.dam-inspector {
  position: sticky;
  top: 8px;
  max-height: calc(100dvh - 28px);
  overflow: auto;
  min-width: 0;
  padding: 17px 19px 19px;
  scrollbar-width: thin;
}
.dam-back { display: none; margin: -5px 0 9px -6px; }
.dam-inspector-head { overflow-wrap: anywhere; }
.dam-inspector-location { display: flex; align-items: center; gap: 7px; margin-bottom: 9px; color: var(--dam-muted); font-size: 12px; }
.dam-inspector-head h2 { font-size: 20px; line-height: 1.35; letter-spacing: -.01em; }
.dam-inspector-head p { margin-top: 5px; color: var(--dam-muted); }
.dam-record-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px 14px; margin: 15px 0; padding: 11px 0; border-block: 1px solid var(--dam-line); }
.dam-record-facts dt, .dam-event-metrics dt { color: var(--dam-muted); font-size: 11px; }
.dam-record-facts dd, .dam-event-metrics dd { margin: 1px 0 0; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.dam-detail-states { display: flex; flex-wrap: wrap; gap: 3px 9px; }
.dam-evidence-box {
  padding: 11px 13px;
  border-inline-start: 2px solid var(--dam-state-ink, var(--dam-line-strong));
  background: var(--dam-soft);
  margin-bottom: 15px;
}
.dam-evidence-box h3 { color: var(--dam-state-ink, var(--dam-ink)); }
.dam-evidence-box .dam-btn-primary {
  background: var(--dam-green);
  border-color: var(--dam-green);
  color: var(--dam-on-green);
}
.dam-evidence-box .dam-btn-primary:not(:disabled):hover { background: color-mix(in srgb, var(--dam-green) 89%, var(--dam-ink)); }
.dam-evidence-box blockquote { margin: 7px 0; overflow-wrap: anywhere; }
.dam-evidence-box p + p { margin-top: 6px; }
.dam-evidence-box .dam-actions, .dam-evidence-box > button { margin-top: 10px; }
.dam-evidence-source { display: flex; align-items: baseline; gap: 8px; color: var(--dam-muted); font-size: 11px; }
.dam-evidence-source code { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dam-body-section h3 { margin-bottom: 7px; }
.dam-body {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: inherit;
  font-size: 13px;
  line-height: 1.62;
  margin: 5px 0 0;
}
.dam-inspector-actions { margin-top: 16px; border-block-start: 1px solid var(--dam-line); padding-top: 12px; }
.dam-delete-confirm { margin-top: 11px; padding: 10px 12px; border: 1px solid var(--dam-line); border-inline-start: 2px solid var(--dam-danger); }
.dam-delete-confirm p { margin-bottom: 7px; }
.dam-editor { display: grid; gap: 11px; margin-top: 15px; }
.dam-editor label { display: grid; gap: 5px; }
.dam-editor :is(input, textarea) {
  width: 100%;
  min-height: 34px;
  padding: 6px 8px;
  color: var(--dam-ink);
  border: 1px solid var(--dam-line-strong);
  border-radius: 6px;
  background: var(--dam-surface);
}
.dam-editor textarea { resize: vertical; }
.dam-empty { display: grid; justify-items: start; gap: 7px; min-height: 158px; padding: 27px 19px; border: 1px solid var(--dam-line); border-radius: 8px; }
.dam-empty p { color: var(--dam-muted); }
.dam-index-usage {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  margin-bottom: 12px;
  padding: 8px 11px;
  min-height: 36px;
  color: var(--dam-ink);
  border: 1px solid var(--dam-line);
  border-radius: 6px;
  background: transparent;
  text-align: start;
}
.dam-index-usage:hover { background: var(--dam-hover); }
.dam-index-label { flex: none; font-size: 12px; }
.dam-index-size { font-size: 12px; white-space: nowrap; }
.dam-index-meter {
  flex: 1;
  height: 5px;
  overflow: hidden;
  background: var(--dam-line);
  border-radius: 2px;
  display: flex;
}
.dam-index-meter i { height: 100%; background: var(--dam-accent); }
.dam-index-meter i + i { background: var(--dam-line-strong); }
.dam-index-meter[data-over] i:first-child { background: var(--dam-warn); }
.dam-index-body { display: grid; gap: 9px; }
.dam-index-body > button { justify-self: start; }
.dam-index-preview { padding: 10px; background: var(--dam-soft); border-radius: 6px; max-block-size: min(54dvh, 600px); overflow: auto; }
.dam-index-preview-button { margin-top: 8px; }
.dam-history-button { margin: 0 0 12px; }
.dam-history-date { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.dam-history-date input { min-height: 34px; max-width: 100%; padding: 4px 7px; border: 1px solid var(--dam-line-strong); border-radius: 6px; background: var(--dam-surface); color: var(--dam-ink); }
.dam-shell .dam-history-result { margin-bottom: 12px; }
.dam-history-issues { margin: 0 0 12px; padding: 8px 12px 8px 28px; border-inline-start: 2px solid var(--dam-warn); }
.dam-history-version { display: grid; justify-items: start; gap: 8px; min-width: 0; padding: 8px 10px; }
.dam-history-version .dam-evidence-box { width: 100%; margin: 0; }
.dam-procedure-body { display: grid; gap: 8px; margin: 0; }
.dam-procedure-body > div { padding: 8px 10px; border: 1px solid var(--dam-line); border-radius: 6px; }
.dam-procedure-body dt { color: var(--dam-clay); font-weight: 600; }
.dam-procedure-body dd { margin: 0; min-width: 0; }
.dam-history-split .dam-split-option { flex-wrap: wrap; }
.dam-library-utilities { display: flex; flex-wrap: wrap; gap: 7px; }
.dam-library-utilities:not(:empty) { margin-bottom: 12px; }
.dam-legacy-button { color: var(--dam-gold); }
.dam-reference-button { color: var(--dam-blue); }
.dam-reference-form, .dam-reference-fields label { display: grid; gap: 8px; min-width: 0; }
.dam-reference-form { gap: 13px; }
.dam-reference-form .dam-reference-allow {
  background: var(--dam-blue);
  border-color: var(--dam-blue);
  color: var(--dam-on-blue);
  font-weight: 600;
}
.dam-reference-form .dam-reference-allow:not(:disabled):hover {
  background: color-mix(in srgb, var(--dam-blue) 94%, var(--dam-surface));
}
.dam-reference-form .dam-reference-allow:disabled {
  background: var(--dam-soft);
  border-color: var(--dam-line);
  color: var(--dam-ink);
  opacity: 1;
}
.dam-reference-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.dam-reference-fields .dam-select { width: 100%; max-width: none; min-width: 0; }
.dam-session-memory-picker { display: grid; gap: 7px; min-width: 0; }
.dam-session-memory-picker .dam-select { width: 100%; min-width: 0; max-width: none; }
.dam-session-memory-modes { display: grid; gap: 6px; min-width: 0; margin: 0; padding: 0; border: 0; }
.dam-session-memory-modes label {
  display: flex; align-items: baseline; gap: 8px; padding: 8px 10px; border: 1px solid var(--dam-line);
  border-radius: 6px; cursor: pointer;
}
.dam-session-memory-modes label:has(:checked) { border-color: var(--dam-accent); background: var(--dam-selected); }
.dam-session-memory-modes:disabled label { cursor: default; }
.dam-session-memory-modes input { margin: 0; accent-color: var(--dam-accent); }
.dam-session-memory-modes small { display: block; }
.dam-split { display: grid; grid-template-columns: minmax(165px, .29fr) minmax(0, 1fr); gap: 12px; align-items: start; }
.dam-split-nav {
  display: grid;
  gap: 3px;
  min-width: 0;
  padding: 5px;
  border: 1px solid var(--dam-line);
  border-radius: 8px;
  background: var(--dam-surface);
}
.dam-split-option {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  min-height: 37px;
  padding: 7px 9px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--dam-ink);
  text-align: start;
}
.dam-split-option > :first-child { overflow-wrap: anywhere; }
.dam-split-option:hover { background: var(--dam-hover); }
.dam-split-option[aria-pressed="true"] {
  background: var(--dam-selected);
  border-color: var(--dam-line);
  box-shadow: inset 2px 0 var(--dam-split-accent, var(--dam-accent));
  font-weight: 600;
}
.dam-activity, .dam-settings-form { display: grid; gap: 15px; }
.dam-audit-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
.dam-audit-toolbar .dam-select { max-width: min(100%, 560px); }
.dam-audit-run { padding: 0 16px 12px; }
.dam-surface, .dam-activity-overview { min-width: 0; border: 1px solid var(--dam-line); border-radius: 8px; background: var(--dam-surface); }
.dam-section-head { align-items: baseline; padding: 13px 16px; }
#dam-pane-activity .dam-section-head h2 { color: var(--dam-blue); }
#dam-pane-maintenance .dam-section-head h2 { color: var(--dam-clay); }
#dam-pane-settings .dam-section-head h2 { color: var(--dam-plum); }
.dam-section-head .dam-note { margin-top: 3px; }
.dam-section-empty { padding: 1px 16px 15px; }
.dam-review-list > li {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 8px 16px;
  border-block-start: 1px solid var(--dam-line);
}
.dam-review-main { display: grid; gap: 1px; flex: 1; min-width: 0; overflow-wrap: anywhere; }
.dam-review-name { font-weight: 560; }
.dam-review-main code { color: var(--dam-muted); font-size: 11px; }
.dam-maintenance { --dam-split-accent: var(--dam-clay); }
.dam-maintenance-content { min-width: 0; }
.dam-maintenance-content .dam-review-list { max-block-size: min(60dvh, 600px); overflow: auto; scrollbar-width: thin; }
.dam-activity-split {
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
  border-block-start: 1px solid var(--dam-line);
}
.dam-chart-legend { display: flex; flex-wrap: wrap; gap: 4px 14px; }
.dam-legend-limit, .dam-legend-excluded { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; color: var(--dam-muted); font-size: 11px; }
.dam-legend-limit::before { content: ''; width: 16px; border-block-start: 1px dashed var(--dam-plum); }
.dam-legend-excluded::before { content: ''; width: 10px; height: 8px; background: var(--dam-chart-cut); border-radius: 2px; }
.dam-chart-scroll { min-width: 0; overflow-x: auto; scrollbar-width: thin; padding-block: 3px 4px; }
.dam-chart { margin: 13px 16px; min-width: 0; align-self: start; display: grid; grid-template-columns: 49px minmax(0, 1fr); column-gap: 8px; }
.dam-chart-axes { display: flex; flex-direction: column; align-items: end; justify-content: space-between; block-size: 142px; padding-block: 3px 1px; color: var(--dam-muted); font-size: 10px; }
.dam-chart-plot { position: relative; height: 139px; border-block-end: 1px solid var(--dam-line-strong); }
.dam-chart-mid, .dam-chart-limit { position: absolute; inset-inline: 0; border-block-start: 1px solid var(--dam-line); pointer-events: none; }
.dam-chart-mid { bottom: 50%; }
.dam-chart-limit { border-block-start: 1px dashed var(--dam-plum); z-index: 1; }
.dam-chart-bars { position: absolute; inset: 0 0 0; display: flex; align-items: stretch; gap: min(1.05cqi, 9px); padding-inline: 3px; }
.dam-chart-bar {
  --dam-bar-fill: var(--dam-chart-fill);
  min-width: 12px;
  flex: 1;
  padding: 0;
  border: 0;
  background: transparent;
  display: flex;
  align-items: end;
  justify-content: center;
}
.dam-chart-bar span { width: 100%; max-width: 50px; background: var(--dam-bar-fill); border-radius: 3px 3px 0 0; }
.dam-chart-bar[data-excluded] { --dam-bar-fill: var(--dam-chart-cut); }
.dam-chart-bar[data-excluded] span { border-block-start: 3px solid var(--dam-clay); }
.dam-chart-bar:is(:hover, [aria-pressed="true"]) span { background: color-mix(in srgb, var(--dam-bar-fill) 75%, var(--dam-ink)); }
.dam-chart-bar[aria-pressed="true"] span { box-shadow: inset 0 0 0 1px var(--dam-ink); }
.dam-chart-bar:focus-visible { outline-offset: -2px; }
.dam-chart figcaption {
  grid-column: 2;
  margin-top: 7px;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 5px;
  color: var(--dam-muted);
  font-size: 10.5px;
}
.dam-event {
  min-width: 0;
  padding: 12px 16px 15px;
  border-inline-start: 1px solid var(--dam-line);
  max-block-size: min(52dvh, 430px);
  overflow: auto;
  scrollbar-width: thin;
  overflow-wrap: anywhere;
}
.dam-event:focus-visible { outline-offset: -3px; }
.dam-event-head { align-items: start; flex-wrap: wrap; }
.dam-event-head > div { min-width: 0; }
.dam-event-head time { font-size: 11px; color: var(--dam-muted); }
.dam-shell .dam-event-session { font-size: 11px; }
.dam-event-metrics { display: flex; gap: 20px; flex-wrap: wrap; margin: 0; }
.dam-event-metrics dd { font-weight: 610; }
.dam-event-content { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 10px; }
.dam-event-legacy { grid-column: 1 / -1; }
.dam-event-content h4 { color: var(--dam-muted); }
.dam-event [data-result="included"] :is(h4, dd) { color: var(--dam-green); }
.dam-event [data-result="excluded"] :is(h4, dd) { color: var(--dam-clay); }
.dam-event-content ul { margin: 4px 0 0; padding-inline-start: 17px; font-size: 11.5px; overflow-wrap: anywhere; }
.dam-audit-tables { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; align-items: start; }
.dam-table-scroll { max-block-size: 390px; overflow: auto; scrollbar-width: thin; }
.dam-data-table { width: 100%; table-layout: fixed; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.dam-data-table tr > * { padding: 7px 9px; text-align: right; border-block-start: 1px solid var(--dam-line); }
.dam-data-table thead { color: var(--dam-muted); background: var(--dam-soft); font-size: 11.5px; }
.dam-data-table thead th { position: sticky; top: 0; background: var(--dam-soft); z-index: 1; }
.dam-data-table tr > :first-child { width: 49%; padding-inline-start: 16px; text-align: left; }
.dam-data-table tr > :last-child { padding-inline-end: 16px; }
.dam-data-table tbody th { font-weight: 500; }
.dam-data-table tbody th span { display: block; }
.dam-column-sort { color: inherit; border: 0; padding: 0; background: transparent; white-space: nowrap; }
.dam-column-sort span { margin-inline-start: 3px; }
.dam-more { margin: 5px 8px; }
.dam-empty-inline { border: 0; min-height: auto; padding: 8px 16px 17px; }
.dam-settings-form { max-width: 840px; }
.dam-setting-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(175px, .78fr);
  align-items: start;
  gap: 18px;
  padding: 13px 16px;
  border-block-start: 1px solid var(--dam-line);
}
.dam-setting-copy label { font-weight: 610; }
.dam-setting-copy p { margin-top: 3px; }
.dam-setting-field { display: grid; gap: 4px; }
.dam-setting-field input[type="text"] {
  width: 100%;
  min-width: 0;
  padding: 4px 8px;
  border: 1px solid var(--dam-line, color-mix(in srgb, currentColor 25%, transparent));
  border-radius: 6px;
  background: var(--dam-surface);
  color: var(--dam-ink);
}
.dam-range { display: flex; align-items: center; gap: 10px; }
.dam-range input { flex: 1; min-width: 70px; accent-color: var(--dam-plum); }
.dam-range output { min-width: 60px; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.dam-setting-source { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px; color: var(--dam-muted); font-size: 11px; }
.dam-preset-group { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; padding: 0 16px 12px; }
.dam-preset { display: grid; gap: 2px; padding: 8px 10px; border: 1px solid var(--dam-line); border-radius: 5px; color: var(--dam-ink); background: transparent; text-align: left; }
.dam-preset span + span { color: var(--dam-muted); font-variant-numeric: tabular-nums; font-size: 11px; }
.dam-preset[aria-pressed="true"] { border-color: var(--dam-plum); background: var(--dam-selected); }
.dam-settings-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; }
.dam-export-surface { display: grid; gap: 10px; padding: 14px 16px 16px; }
.dam-export-surface .dam-section-head { padding: 0; }
.dam-export-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 2px; }
.dam-export-actions .dam-btn { margin: 0; }
.dam-settings-actions .dam-btn-primary {
  background: var(--dam-plum);
  border-color: var(--dam-plum);
  color: var(--dam-on-plum);
}
.dam-settings-actions .dam-btn-primary:not(:disabled):hover {
  background: color-mix(in srgb, var(--dam-plum) 90%, var(--dam-on-plum));
}
.dam-settings-actions .dam-btn-primary:disabled {
  background: transparent;
  border-color: var(--dam-line);
  color: var(--dam-muted);
  opacity: 1;
}
.dam-settings-draft { color: var(--dam-plum); font-weight: 550; }
.dam-check { margin: 0; width: 15px; height: 15px; accent-color: var(--dam-accent); }
.dam-settings-form .dam-check { accent-color: var(--dam-plum); }
.dam-dialog {
  margin: auto;
  padding: 0;
  background: var(--dam-surface);
  color: var(--dam-ink);
  border: 1px solid var(--dam-line-strong);
  border-radius: 9px;
  width: min(640px, calc(100vw - 30px));
  max-height: calc(100dvh - 30px);
  overscroll-behavior: contain;
}
.dam-dialog::backdrop { background: rgb(16 25 38 / 49%); }
.dam-dialog-wide { width: min(880px, calc(100vw - 30px)); }
.dam-dialog-head, .dam-dialog-actions { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 11px 15px; }
.dam-dialog-head { border-block-end: 1px solid var(--dam-line); }
.dam-dialog-actions { justify-content: flex-end; border-block-start: 1px solid var(--dam-line); }
.dam-dialog-body { padding: 14px 15px; min-width: 0; overflow-wrap: anywhere; }
.dam-import-list { max-height: min(46vh, 480px); overflow: auto; scrollbar-width: thin; }
.dam-import-group + .dam-import-group { margin-top: 12px; }
.dam-import-group-head, .dam-import-entry, .dam-import-option { display: flex; align-items: center; gap: 9px; cursor: pointer; padding: 8px 7px; }
.dam-import-group-head { background: var(--dam-soft); }
.dam-import-entry { border-block-end: 1px solid var(--dam-line); }
.dam-import-entry > span:nth-child(2), .dam-import-group-head > span { min-width: 0; flex: 1; display: grid; gap: 2px; }
.dam-import-entry small, .dam-import-group-head small { font-size: 11px; color: var(--dam-muted); }
.dam-import-option { margin-top: 7px; }

@container (max-width: 790px) {
  .dam-audit-tables { grid-template-columns: minmax(0, 1fr); }
}
@container (max-width: 670px) {
  .dam-library-grid { display: block; min-height: 0; }
  .dam-record-list { border: 0; }
  .dam-inspector { position: static; max-height: none; }
  .dam-library-grid[data-detail="closed"] .dam-inspector, .dam-library-grid[data-detail="open"] .dam-record-list { display: none; }
  .dam-back { display: inline-flex; }
  .dam-maintenance, .dam-activity-split { grid-template-columns: minmax(0, 1fr); }
  .dam-maintenance .dam-split-nav { display: flex; flex-wrap: wrap; }
  .dam-event { border-inline-start: 0; border-block-start: 1px solid var(--dam-line); }
}
@container (max-width: 500px) {
  .dam-shell { padding-block-start: 16px; }
  .dam-header h1 { font-size: 22px; }
  .dam-tabs { gap: 10px; }
  .dam-filters { width: 100%; }
  .dam-filters .dam-select { flex: 1 1 90px; max-width: none; min-width: 0; }
  .dam-record-columns, .dam-record { grid-template-columns: minmax(0, 1fr) 67px 30px; column-gap: 7px; padding-inline: 10px; }
  .dam-record-group-head { padding-inline: 10px; }
  .dam-group-caption { font-size: 10px; }
  .dam-inspector { padding: 13px; }
  .dam-index-usage { flex-wrap: wrap; gap: 5px 10px; }
  .dam-index-meter { flex-basis: 100%; order: 2; }
  .dam-index-label { flex: 1; }
  .dam-section-head, .dam-review-list > li { padding-inline: 11px; }
  .dam-review-list > li { gap: 7px; flex-wrap: wrap; }
  .dam-section-head { flex-wrap: wrap; }
  .dam-chart figcaption > :nth-child(2) { flex-basis: 100%; order: 1; }
  .dam-setting-row { grid-template-columns: minmax(0, 1fr); gap: 7px; }
  .dam-event-content { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 570px) {
  .dam-index-split, .dam-history-split, .dam-reference-fields { grid-template-columns: minmax(0, 1fr); }
  :is(.dam-index-split, .dam-history-split) .dam-split-nav { display: flex; flex-wrap: wrap; }
}
`;
		// src/client/MemoryPanelIcon.tsx
		function MemoryPanelIcon(_props) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				"aria-hidden": true,
				width: "16",
				height: "16",
				viewBox: "0 0 24 24",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.7",
				strokeLinecap: "round",
				strokeLinejoin: "round",
				style: {
					display: "block",
					margin: "auto"
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M9.5 3a3 3 0 0 0-3 3 3 3 0 0 0-2.4 4.6A3.2 3.2 0 0 0 4.5 16a3 3 0 0 0 3 4.5c.9.6 2 .5 2-.5V4.5c0-1-.9-1.5-2-1.5Z" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M14.5 3a3 3 0 0 1 3 3 3 3 0 0 1 2.4 4.6 3.2 3.2 0 0 1-.4 5.4 3 3 0 0 1-3 4.5c-.9.6-2 .5-2-.5V4.5c0-1 .9-1.5 2-1.5Z" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
						cx: "8",
						cy: "9",
						r: "0.6",
						fill: "currentColor",
						stroke: "none"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
						cx: "10",
						cy: "13.5",
						r: "0.6",
						fill: "currentColor",
						stroke: "none"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
						cx: "16",
						cy: "9",
						r: "0.6",
						fill: "currentColor",
						stroke: "none"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
						cx: "14",
						cy: "13.5",
						r: "0.6",
						fill: "currentColor",
						stroke: "none"
					})
				]
			});
		}
		// src/client/locales.ts
		/** 记忆面板的简体中文与英文词典。 */
		const zh = {
			panel: "记忆",
			title: "持久记忆",
			loading: "正在读取记忆…",
			error: "暂时无法读取记忆。",
			retry: "重试",
			refresh: "刷新",
			empty: "还没有任何记忆。对智能体说\"记住…\"即可写入第一条。",
			emptyTitle: "还没有记忆",
			userScopeShort: "用户记忆",
			allScopes: "全部作用域",
			clearFilters: "清除筛选",
			projectScope: "全部工作区",
			activeState: "正常",
			muteAction: "停用",
			unmuteAction: "恢复",
			reads: "次读取",
			edit: "编辑",
			save: "保存",
			cancel: "取消",
			delete: "删除",
			confirmDelete: "删除这条记忆？",
			deleteFailed: "无法删除这条记忆。",
			saveFailed: "无法保存记忆，请重试。",
			pinAction: "置顶",
			unpinAction: "取消置顶",
			projectNeedsSession: "打开此工作区的会话后，可以读取正文和修改记忆。",
			currentBadge: "当前工作区",
			searchPlaceholder: "搜索记忆、正文或关键词…",
			searchingBodies: "正在搜索正文…",
			searchBodyFailed: "正文搜索失败。当前结果来自标题、摘要和名称。",
			searchMetadataOnly: "此范围可搜索标题、摘要和名称。",
			searchBodyScope: "正文搜索覆盖所选范围内的用户记忆，以及当前或选定工作区。",
			searchHitBody: "正文命中",
			searchHitKeyword: "关键词命中",
			noSearchHits: "没有匹配的记忆。",
			staleShort: "陈旧",
			mutedShort: "已停用",
			allTypes: "全部类型",
			readonlyBadge: "只读",
			bodyLoading: "读取正文…",
			bodyLoadFailed: "正文读取失败。",
			descriptionField: "摘要",
			bodyField: "正文",
			titleField: "标题",
			importBtn: "从 Claude Code 导入",
			importTitle: "导入 Claude Code 记忆",
			importEmpty: "没有找到 Claude Code 的记忆文件。",
			importScanFailed: "扫描失败。",
			importRunFailed: "导入/撤销执行失败(已完成的不会重复,可重试;列表已刷新)。",
			importAllToUser: "全部存到用户记忆",
			importApplyCount: "应用（导入 {n} / 撤销 {r}）",
			importApplying: "应用中…",
			importRevokeWarning: "取消勾选已导入的条目可撤销导入。修改过的记忆会保留。",
			importStateImported: "已导入",
			importStateLegacy: "旧版导入",
			importStateModified: "已修改",
			importStateConflict: "同名占用",
			importKeptNote: "另有 {k} 条已修改/找不到,未撤销。",
			importDone: "导入 {n} 条，撤销 {r} 条，跳过 {s} 条，失败 {f} 条。",
			importedBadge: "从 Claude Code 导入",
			statsProjectsRecent: "按最近的注入记录统计。",
			statsProjectInjections: "注入",
			statsProjectAvg: "平均体积",
			scopeUser: "用户级",
			scopeProject: "项目级",
			statusCandidate: "待验证",
			statusVerified: "已验证",
			statusDisputed: "有争议",
			statusSuperseded: "已取代",
			verifyAction: "验证",
			disputeAction: "质疑",
			restoreAction: "恢复为待验证",
			evidenceTitle: "会话摘录",
			healthNone: "暂无条目。",
			healthCrossScope: "跨层同名",
			healthNearDup: "内容近似",
			exportTip: "复制未过期的已验证或无状态记忆。",
			exportAllTitle: "导出记忆",
			exportAllHint: "把 ~/.dsh/memory 下的全部记忆（含索引与各项目目录）打包下载，用于留档或迁移。",
			exportAllMarkdown: "导出 Markdown",
			exportAllJson: "导出 JSON 备份",
			exportAllDone: "已开始下载",
			exportAllFailed: "导出失败",
			exportDone: "已复制到剪贴板",
			exportFailed: "导出失败",
			importHint: "Claude Code 有 {n} 条记忆可同步",
			settingsTitle: "设置",
			presetFocus: "精简",
			presetCompanion: "宽松",
			setMaxBytes: "注入预算",
			setMaxBytesHint: "索引和固定提示词共用这个上限。",
			setMinImportance: "新记忆的最低重要度",
			setMinImportanceHint: "低于此分的候选不会新建记录。0 表示关闭门槛。",
			setStaleDays: "隐藏长期未读的记忆",
			setStaleDaysHint: "超过指定天数且从未被读取的记忆退出自动注入，文件会保留。0 表示关闭。",
			setAutoSummarize: "会话结束后提取记忆",
			setAutoSummarizeMax: "单次写入上限",
			setSave: "保存设置",
			setSaved: "设置已保存。",
			setSaveFailed: "保存失败",
			expiredBadge: "已过期",
			expiredAgo: "已过期 {n} 天",
			renewAction: "续期 90 天",
			renewFailed: "续期失败",
			validUntilField: "有效期（天）",
			validUntilHint: "填数字设置或续期。清空已有数值可改为永久保留。",
			validUntilNone: "永久",
			dreamTitle: "维护建议",
			dreamMerge: "合并",
			dreamPromote: "置顶",
			dreamRetire: "停用",
			dreamApply: "应用",
			dreamApplied: "已应用",
			dreamFailed: "应用失败",
			dreamEmpty: "暂无维护建议。",
			dreamStale: "记忆库已更新，旧建议已过期。",
			libraryTab: "记忆库",
			activityTab: "注入记录",
			maintenanceTab: "维护",
			memoryCount: "{n} 条记忆",
			filteredCount: "{n} / {total} 条",
			memoryName: "记忆",
			memoryState: "状态",
			memoryReads: "主动读取",
			memoryShown: "搜索展示",
			memoryLegacyReads: "旧版混合计数",
			resultList: "记忆列表",
			scopeFilter: "按作用域筛选",
			typeFilter: "按类型筛选",
			statusFilter: "按状态筛选",
			allStatuses: "全部状态",
			currentScope: "当前工作区",
			kindUser: "用户",
			kindFeedback: "反馈",
			kindProject: "项目",
			kindReference: "引用",
			emptyLibrary: "在对话里让智能体记住一件事，或从 Claude Code 导入。",
			clearSearch: "清空搜索",
			pickMemory: "从列表中选择一条记忆查看详情。",
			backToList: "返回列表",
			recordDetails: "记忆详情",
			recordUpdated: "最近更新",
			diskIndex: "磁盘索引",
			indexIncluded: "已列入",
			indexExcluded: "未列入",
			recordValidity: "有效期",
			sourceSession: "来源会话",
			historyTitle: "版本历史",
			historyLatest: "版本链末项",
			historyOpenRecord: "打开这条记忆",
			historyMissing: "找不到关联版本",
			historyUnconfirmed: "版本关系未确认，可能已撤销或只写入了一侧",
			historyConflict: "存在多个版本指向，无法判断先后",
			historyCycle: "版本链接形成循环",
			historyLimit: "已达到单次版本展示上限",
			effectiveTime: "事实生效时间",
			effectiveTimeLocal: "事实生效时间（本地时间）",
			effectiveTimeHelp: "根据来源填写。修改记忆内容或有效期后，需要重新确认生效时间。",
			effectiveTimeInvalid: "请选择明确的本地时间，且不得晚于现在或达到有效期截止时间。",
			historyTimeLabel: "按时间查版本（本地时间）",
			historyTimeLookup: "查版本",
			historyTimeFrom: "匹配的版本从 {from} 起生效。",
			historyTimeRange: "匹配的版本从 {from} 生效，到 {until} 结束。",
			historyTimeInvalid: "请选择明确的本地时间，且不得晚于现在。",
			historyTimeIncomplete: "版本链不完整，无法判断指定时间的版本。",
			historyTimeUnconfirmed: "所需的事实生效时间尚未确认。",
			historyTimeConflict: "已记录的生效时间或有效期有冲突，请核对。",
			historyTimeOutside: "这个时间没有处于有效期内的已存版本。",
			historyTimeDisputed: "这个时间对应的版本有争议，请先核对来源。",
			reviewEvidenceMissing: "这条记忆没有保存会话摘录。",
			procedureLabel: "流程",
			trackedEvent: "事件",
			eventTimeline: "事件时间线",
			eventMonth: "{month} · {n} 条",
			eventUnknownMonth: "日期未知 · {n} 条",
			eventAllMonths: "全部日期 · {n} 条",
			eventOccurredOn: "发生日期",
			eventUnknownDate: "日期未知",
			eventNoMatches: "当前筛选条件下没有事件",
			procedurePreconditions: "前置条件",
			procedureSteps: "操作步骤",
			procedureVerification: "验证方法",
			procedureSource: "来源",
			procedureFormatInvalid: "补齐前置条件、步骤、验证和来源后即可复核。",
			reviewProcedureHint: "核对下方的适用条件、操作步骤和验证结果。确认后 Agent 可复用这一版流程。",
			reviewCandidateHint: "待验证的记忆可以参与自动注入。",
			reviewCandidateAging: "超过 90 天未验证，自动注入时排序降权。",
			reviewDisputedHint: "有争议的记忆不会进入后续会话的自动注入。",
			queueTitle: "待复核",
			queueEmpty: "目前没有待验证或有争议的记忆。",
			actionUnavailable: "暂时无法加载此页。",
			indexPreview: "查看索引",
			indexEstimate: "当前作用域的索引估算",
			legacyProjectName: "旧版 · {name}",
			legacyAdoptReview: "确认旧版记忆归属",
			legacyAdoptDetails: "请确认目录 {slug} 的记录属于 {cwd}。确认后复制到当前工作区，保留原文件和现有同名记录。",
			legacyAdoptConfirm: "确认归属并复制",
			legacyAdopted: "已复制 {copied} 条记忆。保留 {conflicts} 条同名记录，跳过 {skipped} 条无法识别的旧记录。",
			legacyAdoptFailed: "复制旧版记忆失败。请刷新后确认当前工作区和旧版目录的归属。",
			legacyClaimed: "对应的旧版记忆目录已分配给另一工作区。",
			worktreeMode: "同仓 worktree",
			worktreeHelp: "选择接收工作区中的打开会话，再选择同一 Git 仓库中的来源 worktree。关联保存到工作区，默认模式的 Agent 可以按需查阅。",
			worktreeAllow: "保存关联",
			worktreeActive: "已连接 {project}。用 memory_search 的 worktree 作用域查阅。",
			worktreeStale: "与 {project} 的关联暂不可用。Git 工作树可能已移除或迁移。",
			worktreeUnavailable: "未能验证接收会话属于本机的 Git worktree。",
			worktreeDefaultOnly: "使用默认记忆模式的会话才能建立关联。",
			worktreeNoSources: "同仓库的其他 worktree 暂无可关联的记忆库。",
			sessionModeTitle: "会话记忆",
			sessionModeHelp: "在第一次发送消息前选择空白会话并保存。托管子会话沿用父会话的模式。",
			sessionModeDefault: "默认",
			sessionModeDefaultHelp: "使用当前工作区和已启用的用户记忆。Agent 可按需检索其他项目的经验。",
			sessionModeWorkspace: "仅工作区",
			sessionModeWorkspaceHelp: "注入、记忆工具和固化只使用当前工作区。",
			sessionModeOff: "禁用记忆",
			sessionModeOffHelp: "停用此插件的注入、记忆工具和自动固化。",
			sessionModeLocked: "这个会话的记忆模式已锁定。请为新的空白会话设置模式。",
			sessionModeOpenRequired: "请先在 DSH 打开这个会话。",
			sessionModeSaved: "已保存会话记忆模式。",
			sessionModeSaveFailed: "未能保存会话记忆模式。",
			referenceReceiver: "接收会话",
			referenceSelectSession: "选择会话",
			referenceSource: "来源工作树",
			referenceSelectSource: "选择工作树",
			referenceRevoke: "撤销关联",
			referenceFailed: "无法更新工作树关联。请打开接收会话后重试。",
			indexLimit: "当前上限",
			indexNote: "含提示词固定开销，历史实际用量见注入记录。",
			indexNoRows: "当前作用域没有索引内容。",
			overBudget: "预计超出预算 {bytes}",
			fixedAllowance: "固定开销预留",
			auditEmpty: "还没有注入记录。",
			auditEmptyHint: "当会话装入记忆索引，记录会出现在这里。",
			auditSummary: "{injections} 次注入，{sessions} 个会话，平均 {bytes}",
			auditSession: "会话",
			auditHistoricalBudget: "当时上限",
			auditFrozen: "首条用户消息后定格的会话快照。",
			auditProvisional: "首条用户消息前或无用户输入时的注入。",
			auditScopeUnknown: "旧日志未记录作用域",
			auditLegacyDetails: "旧版日志只记录了记忆名称，无法区分来自用户还是工作区。",
			auditConsolidation: "最近一次自动固化",
			auditRunDisabled: "自动固化当前已关闭。",
			auditRunEmpty: "当前范围还没有固化记录。",
			auditRunCompleted: "完成",
			auditRunNoTranscript: "无可固化的转写",
			auditRunNoRoute: "会话未选模型",
			auditRunUnavailable: "模型服务不可用",
			auditRunTruncated: "模型输出达到上限",
			auditRunInvalid: "模型输出格式无效",
			auditRunAborted: "已中止",
			auditRunFailed: "固化失败",
			auditRunCounts: "{candidates} 条模型候选，写入 {written} 条",
			auditLatest: "最近 {n} 次注入",
			auditSelect: "{date}，{project}，{bytes}，截断 {n} 条",
			auditVolume: "注入体积",
			auditEventMemory: "已注入",
			auditEventTruncated: "超出预算",
			auditEventNoNames: "这次记录未保存具体条目。",
			auditTruncated: "截断",
			auditWorkspace: "工作区",
			auditUnknownWorkspace: "未知工作区",
			auditByMemory: "按记忆",
			auditByWorkspace: "按工作区",
			auditComparisonNote: "注入、截断和搜索展示按所选工作区统计。主动读取是记忆的累计次数。搜索展示以保留日志为准。",
			auditAllRows: "显示全部 {n} 条",
			auditLessRows: "收起列表",
			maintenanceExpired: "已过期",
			maintenanceIdle: "长期未读",
			maintenanceConflicts: "可能重复",
			maintenanceLinks: "找不到目标的引用",
			maintenanceIdleMeta: "{n} 天未读",
			maintenanceInspect: "查看",
			maintenanceProposalUnavailable: "暂时无法加载维护建议。",
			settingsBudget: "注入与保留",
			settingsProactive: "主动记忆",
			setProactive: "开启主动记忆",
			setProactiveHint: "每轮结束由判定模型检查是否值得记；关闭后只保留模型自己调用 memory_write。",
			setProactiveMode: "判定后的动作",
			setProactiveModeHint: "智能：高置信静默写，feedback 与低置信先问；总是询问：一律先问；总是静默写入：一律直接写。",
			proactiveMode_hybrid: "智能（推荐）",
			proactiveMode_ask: "总是询问",
			proactiveMode_auto: "总是静默写入",
			setProactiveMinLines: "判定间隔",
			setProactiveMinLinesHint: "累积多少条新消息才判定一次，越大越省 token。",
			setProactiveMaxTokens: "判定输出上限",
			setProactiveMaxTokensHint: "太小会被推理 token 挤成 max-tokens，默认 1200。",
			setProactiveMinConfidence: "静默写入置信度",
			setProactiveMinConfidenceHint: "智能模式下达到该置信度才不再询问。",
			setProactiveProvider: "判定模型 provider",
			setProactiveProviderHint: "从已配置的模型供应商里选；选「跟随当前会话」则用会话自己的路由。",
			setProactiveModel: "判定模型",
			setProactiveModelHint: "从所选供应商的模型里选；选「跟随当前会话」则用会话自己的模型。",
			llmFollowSession: "跟随当前会话",
			settingsConsolidation: "自动固化",
			presetLabel: "预算预设",
			presetBalanced: "标准",
			defaultProfile: "配置默认值",
			overrideValue: "已自定义",
			settingOff: "关闭",
			settingDays: "{n} 天",
			resetSetting: "重置 {name}",
			settingsDraft: "有未保存的改动",
			settingsAutoHint: "在会话结束后提取值得长期保留的事实。",
			settingsMaxHint: "限制每次自动固化新写入的条数。",
			keepEditing: "请先保存或取消编辑。",
			importShort: "导入…",
			exportShort: "复制 AGENTS.md 片段",
			doneAction: "完成",
			dismissAction: "关闭提示",
			closeDialog: "关闭"
		};
		const en = {
			panel: "Memory",
			title: "Persistent memory",
			loading: "Loading memories…",
			error: "Could not load memories right now.",
			retry: "Retry",
			refresh: "Refresh",
			empty: "No memories yet. Tell the agent \"remember…\" to write the first one.",
			emptyTitle: "No memories yet",
			userScopeShort: "User memories",
			allScopes: "All scopes",
			clearFilters: "Clear filters",
			projectScope: "All workspaces",
			activeState: "Active",
			muteAction: "Mute",
			unmuteAction: "Unmute",
			reads: "reads",
			edit: "Edit",
			save: "Save",
			cancel: "Cancel",
			delete: "Delete",
			confirmDelete: "Delete this memory?",
			deleteFailed: "Could not delete the memory.",
			saveFailed: "Could not save the memory. Try again.",
			pinAction: "Pin",
			unpinAction: "Unpin",
			projectNeedsSession: "Open a session in this workspace to read the body or make changes.",
			currentBadge: "Current workspace",
			searchPlaceholder: "Search memories, body text, or keywords…",
			searchingBodies: "Searching body text…",
			searchBodyFailed: "Body search failed. Results use titles, summaries, and names.",
			searchMetadataOnly: "This scope supports title, summary, and name search.",
			searchBodyScope: "Body search covers user memory and the current or selected workspace within the chosen scope.",
			searchHitBody: "Body match",
			searchHitKeyword: "Keyword match",
			noSearchHits: "No matching memories.",
			staleShort: "stale",
			mutedShort: "muted",
			allTypes: "All types",
			readonlyBadge: "read-only",
			bodyLoading: "Loading body…",
			bodyLoadFailed: "Could not load the body.",
			descriptionField: "Description",
			bodyField: "Body",
			titleField: "Title",
			importBtn: "Import from Claude Code",
			importTitle: "Import Claude Code memories",
			importEmpty: "No Claude Code memory files were found.",
			importScanFailed: "Scan failed.",
			importRunFailed: "Import/revoke run failed (completed items are kept; safe to retry — list refreshed).",
			importAllToUser: "Import into user memories",
			importApplyCount: "Apply ({n} import / {r} remove)",
			importApplying: "Applying…",
			importRevokeWarning: "Uncheck an imported item to remove it. Edited memories are kept.",
			importStateImported: "imported",
			importStateLegacy: "legacy import",
			importStateModified: "modified",
			importStateConflict: "name taken",
			importKeptNote: "{k} changed/missing entries were kept.",
			importDone: "Imported {n}, removed {r}, skipped {s}, failed {f}.",
			importedBadge: "Imported from Claude Code",
			statsProjectsRecent: "Based on the recent injection log.",
			statsProjectInjections: "Injections",
			statsProjectAvg: "Avg. size",
			scopeUser: "User scope",
			scopeProject: "Project scope",
			statusCandidate: "candidate",
			statusVerified: "verified",
			statusDisputed: "disputed",
			statusSuperseded: "superseded",
			verifyAction: "Verify",
			disputeAction: "Dispute",
			restoreAction: "Restore as unverified",
			evidenceTitle: "Session excerpt",
			healthNone: "No items.",
			healthCrossScope: "same name, both layers",
			healthNearDup: "Similar content",
			exportTip: "Copy unexpired verified or unmarked memories.",
			exportAllTitle: "Export memories",
			exportAllHint: "Download every memory under ~/.dsh/memory, including the index and each project directory, for archiving or migration.",
			exportAllMarkdown: "Export Markdown",
			exportAllJson: "Export JSON backup",
			exportAllDone: "Download started",
			exportAllFailed: "Export failed",
			exportDone: "Copied to clipboard",
			exportFailed: "Export failed",
			importHint: "{n} Claude Code memories ready to sync",
			settingsTitle: "Settings",
			presetFocus: "Compact",
			presetCompanion: "Expanded",
			setMaxBytes: "Injection budget",
			setMaxBytesHint: "The index and fixed prompt text share this limit.",
			setMinImportance: "Minimum importance for new memories",
			setMinImportanceHint: "Candidates below this score are skipped. Set to 0 to disable the minimum.",
			setStaleDays: "Hide old unread memories",
			setStaleDaysHint: "Never-read memories older than this leave automatic injection. Their files are kept. Set to 0 to disable.",
			setAutoSummarize: "Extract memories at session end",
			setAutoSummarizeMax: "Maximum writes per run",
			setSave: "Save settings",
			setSaved: "Settings saved.",
			setSaveFailed: "Save failed",
			expiredBadge: "expired",
			expiredAgo: "expired {n} d ago",
			renewAction: "Renew for 90 days",
			renewFailed: "renew failed",
			validUntilField: "Retention (days)",
			validUntilHint: "Enter a number to set or renew the expiry. Clear a saved value to keep the memory indefinitely.",
			validUntilNone: "permanent",
			dreamTitle: "Maintenance suggestions",
			dreamMerge: "merge",
			dreamPromote: "pin",
			dreamRetire: "mute",
			dreamApply: "Apply",
			dreamApplied: "applied",
			dreamFailed: "apply failed",
			dreamEmpty: "No maintenance suggestions.",
			dreamStale: "The library changed. The previous suggestions expired.",
			libraryTab: "Library",
			activityTab: "Injection log",
			maintenanceTab: "Review",
			memoryCount: "{n} memories",
			filteredCount: "{n} of {total}",
			memoryName: "Memory",
			memoryState: "Status",
			memoryReads: "Explicit reads",
			memoryShown: "Shown in search",
			memoryLegacyReads: "Legacy mixed count",
			resultList: "Memory list",
			scopeFilter: "Filter by scope",
			typeFilter: "Filter by type",
			statusFilter: "Filter by status",
			allStatuses: "All statuses",
			currentScope: "Current workspace",
			kindUser: "User",
			kindFeedback: "Feedback",
			kindProject: "Project",
			kindReference: "Reference",
			emptyLibrary: "Ask an agent to remember something in chat, or import from Claude Code.",
			clearSearch: "Clear search",
			pickMemory: "Select a memory from the list to see its details.",
			backToList: "Back to list",
			recordDetails: "Memory details",
			recordUpdated: "Last updated",
			diskIndex: "On-disk index",
			indexIncluded: "Listed",
			indexExcluded: "Unlisted",
			recordValidity: "Expires",
			sourceSession: "Source session",
			historyTitle: "Version history",
			historyLatest: "Latest linked version",
			historyOpenRecord: "Open this memory",
			historyMissing: "Linked version missing",
			historyUnconfirmed: "Link unconfirmed. It may have been revoked or saved on one side only",
			historyConflict: "Conflicting links make version order unclear",
			historyCycle: "Version links form a cycle",
			historyLimit: "Reached the version display limit",
			effectiveTime: "Effective from",
			effectiveTimeLocal: "Effective from (local time)",
			effectiveTimeHelp: "Confirm the start time from your sources. Review it again after updating the content or retention period.",
			effectiveTimeInvalid: "Choose an unambiguous local time at or before now and earlier than the expiry.",
			historyTimeLabel: "Find a version by local time",
			historyTimeLookup: "Find version",
			historyTimeFrom: "The matching version took effect on {from}.",
			historyTimeRange: "The matching version was effective from {from} until {until}.",
			historyTimeInvalid: "Choose an unambiguous local time at or before now.",
			historyTimeIncomplete: "The version history is incomplete. The version at this time is unknown.",
			historyTimeUnconfirmed: "A required effective time has yet to be confirmed.",
			historyTimeConflict: "The saved effective dates or expiry dates conflict.",
			historyTimeOutside: "No saved version was effective at this time.",
			historyTimeDisputed: "The version at this time is disputed. Check its source before relying on it.",
			reviewEvidenceMissing: "No session excerpt was saved for this memory.",
			procedureLabel: "Procedure",
			trackedEvent: "Event",
			eventTimeline: "Event timeline",
			eventMonth: "{month} · {n}",
			eventUnknownMonth: "Unknown date · {n}",
			eventAllMonths: "All dates · {n}",
			eventOccurredOn: "Occurred on",
			eventUnknownDate: "Unknown date",
			eventNoMatches: "No events match the current filters",
			procedurePreconditions: "Preconditions",
			procedureSteps: "Steps",
			procedureVerification: "Verification",
			procedureSource: "Source",
			procedureFormatInvalid: "Complete the preconditions, steps, verification, and source before review.",
			reviewProcedureHint: "Check the preconditions, steps, and successful verification below. Approval lets the agent reuse this version.",
			reviewCandidateHint: "Unverified memories can be injected automatically.",
			reviewCandidateAging: "Unverified for over 90 days. Ranked lower for automatic injection.",
			reviewDisputedHint: "Disputed memories are excluded from automatic injection in future sessions.",
			queueTitle: "Needs review",
			queueEmpty: "No unverified or disputed memories.",
			actionUnavailable: "This view is temporarily unavailable.",
			indexPreview: "View index",
			indexEstimate: "Index estimate for active scopes",
			legacyProjectName: "Legacy · {name}",
			legacyAdoptReview: "Review ownership of legacy memories",
			legacyAdoptDetails: "Confirm that {slug} belongs to {cwd}. This copies memories to the current workspace and preserves the original files and existing entries with the same name.",
			legacyAdoptConfirm: "Confirm ownership and copy",
			legacyAdopted: "Copied {copied} memories. Kept {conflicts} existing entries with the same name and skipped {skipped} unreadable legacy entries.",
			legacyAdoptFailed: "Could not copy legacy memories. Refresh and check which workspace owns the legacy directory.",
			legacyClaimed: "The matching legacy directory was assigned to another workspace.",
			worktreeMode: "Same-repo worktree",
			worktreeHelp: "Choose an open session in the receiving workspace, then a source worktree in the same Git repository. This saves the link for on-demand reads from sessions in default memory mode.",
			worktreeAllow: "Save link",
			worktreeActive: "Linked to {project}. Search using the worktree scope in memory_search.",
			worktreeStale: "The link to {project} is unavailable. The Git worktree may have moved or been removed.",
			worktreeUnavailable: "Could not verify the receiving session as a local Git worktree.",
			worktreeDefaultOnly: "Create a link from a session in default memory mode.",
			worktreeNoSources: "Other worktrees in this repository have no memory library to link.",
			sessionModeTitle: "Session memory",
			sessionModeHelp: "Select a blank session and save before sending its first message. Managed subagents inherit their parent session’s mode.",
			sessionModeDefault: "Default",
			sessionModeDefaultHelp: "Use the current workspace and enabled user memory. The agent can look up examples from other projects on demand.",
			sessionModeWorkspace: "Workspace only",
			sessionModeWorkspaceHelp: "Injection, memory tools, and consolidation use this workspace only.",
			sessionModeOff: "Disable memory",
			sessionModeOffHelp: "Disable this plugin’s injection, memory tools, and automatic consolidation.",
			sessionModeLocked: "This session’s memory mode is locked. Choose a new blank session to set a mode.",
			sessionModeOpenRequired: "Open this session in DSH first.",
			sessionModeSaved: "Session memory mode saved.",
			sessionModeSaveFailed: "Could not save the session memory mode.",
			referenceReceiver: "Receiving session",
			referenceSelectSession: "Choose a session",
			referenceSource: "Source worktree",
			referenceSelectSource: "Choose a worktree",
			referenceRevoke: "Remove link",
			referenceFailed: "Could not update the worktree link. Open the receiving session and try again.",
			indexLimit: "Current limit",
			indexNote: "Includes a prompt allowance. See the injection log for measured usage.",
			indexNoRows: "No index content for the active scopes.",
			overBudget: "Estimated {bytes} over budget",
			fixedAllowance: "Prompt allowance",
			auditEmpty: "No injections recorded yet.",
			auditEmptyHint: "Records appear here when a session loads the memory index.",
			auditSummary: "{injections} injections, {sessions} sessions, {bytes} on average",
			auditSession: "Session",
			auditHistoricalBudget: "Budget at the time",
			auditFrozen: "Session snapshot frozen after the first user message.",
			auditProvisional: "Injection before the first user message or in a session without user input.",
			auditScopeUnknown: "Older log, scope unknown",
			auditLegacyDetails: "This older log recorded memory names only. Their user or workspace scope is unknown.",
			auditConsolidation: "Latest automatic consolidation",
			auditRunDisabled: "Automatic consolidation is off.",
			auditRunEmpty: "No consolidation recorded for this scope yet.",
			auditRunCompleted: "Completed",
			auditRunNoTranscript: "No transcript to consolidate",
			auditRunNoRoute: "No model selected",
			auditRunUnavailable: "Model service unavailable",
			auditRunTruncated: "Model output limit reached",
			auditRunInvalid: "Invalid model output",
			auditRunAborted: "Cancelled",
			auditRunFailed: "Consolidation failed",
			auditRunCounts: "{candidates} model candidates, {written} saved",
			auditLatest: "Last {n} injections",
			auditSelect: "{date}, {project}, {bytes}, {n} excluded",
			auditVolume: "Injected size",
			auditEventMemory: "Included",
			auditEventTruncated: "Excluded by budget",
			auditEventNoNames: "This entry has no saved item names.",
			auditTruncated: "Excluded",
			auditWorkspace: "Workspace",
			auditUnknownWorkspace: "Unknown workspace",
			auditByMemory: "By memory",
			auditByWorkspace: "By workspace",
			auditComparisonNote: "Inclusions, exclusions, and search displays use the workspace filter. Explicit reads are lifetime counts. Search displays cover the retained log.",
			auditAllRows: "Show all {n}",
			auditLessRows: "Show fewer",
			maintenanceExpired: "Expired",
			maintenanceIdle: "Long unread",
			maintenanceConflicts: "Possible duplicates",
			maintenanceLinks: "Broken references",
			maintenanceIdleMeta: "Unread for {n} days",
			maintenanceInspect: "View",
			maintenanceProposalUnavailable: "Maintenance suggestions are temporarily unavailable.",
			settingsBudget: "Injection and retention",
			settingsProactive: "Proactive memory",
			setProactive: "Enable proactive memory",
			setProactiveHint: "After each turn a judge model checks whether anything is worth keeping. Off keeps only the model's own memory_write calls.",
			setProactiveMode: "Action after judging",
			setProactiveModeHint: "Smart: silent write for high confidence, ask for feedback or low confidence. Always ask: ask every time. Always silent: write every time.",
			proactiveMode_hybrid: "Smart (recommended)",
			proactiveMode_ask: "Always ask",
			proactiveMode_auto: "Always silent",
			setProactiveMinLines: "Judge interval",
			setProactiveMinLinesHint: "How many new messages accumulate before a judge call. Larger saves tokens.",
			setProactiveMaxTokens: "Judge output limit",
			setProactiveMaxTokensHint: "Too small and reasoning tokens push it into max-tokens; default 1200.",
			setProactiveMinConfidence: "Silent-write confidence",
			setProactiveMinConfidenceHint: "In Smart mode, confidence at or above this writes without asking.",
			setProactiveProvider: "Judge provider",
			setProactiveProviderHint: "Pick one of your configured providers, or follow the current session route.",
			setProactiveModel: "Judge model",
			setProactiveModelHint: "Pick a model of the selected provider, or follow the current session model.",
			llmFollowSession: "Follow current session",
			settingsConsolidation: "Consolidation",
			presetLabel: "Budget presets",
			presetBalanced: "Standard",
			defaultProfile: "Profile default",
			overrideValue: "Customized",
			settingOff: "Off",
			settingDays: "{n} days",
			resetSetting: "Reset {name}",
			settingsDraft: "Unsaved changes",
			settingsAutoHint: "Extract durable facts after a session ends.",
			settingsMaxHint: "Limit how many memories a consolidation run can write.",
			keepEditing: "Save or cancel the current edit first.",
			importShort: "Import…",
			exportShort: "Copy AGENTS.md snippet",
			doneAction: "Done",
			dismissAction: "Dismiss",
			closeDialog: "Close"
		};
		// src/client/index.ts
		/** 词典命名空间。 */
		const NS = "autoMemory";
		/** 侧栏入口与主面板共用的面板 id。 */
		const PANEL_ID = "auto-memory";
		/** 浏览器半依赖的服务(slots/locale 为 web 组合必有;sessions 来自基线 client-store)。 */
		const inject = [
			"slots",
			"locale",
			"sessions"
		];
		const BASE = "/api/auto-memory";
		function memoryFace(ctx) {
			return {
				list: async () => {
					const cwd = currentCwd(ctx);
					const query = cwd === void 0 ? "" : `?cwd=${encodeURIComponent(cwd)}`;
					const response = await fetch(`${BASE}/groups.list${query}`, { headers: { "cache-control": "no-store" } });
					if (!response.ok) throw new Error(`groups.list HTTP ${String(response.status)}`);
					return await response.json();
				},
				adoptLegacy: (cwd, slug) => fetch(`${BASE}/project.legacy.adopt`, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						cwd,
						slug,
						confirmed: true
					})
				}),
				referenceSessions: () => {
					const byId = ctx.get("sessions")?.list?.getSnapshot?.()?.byId ?? {};
					return Object.entries(byId).sort(([, a], [, b]) => Number(b.running === true) - Number(a.running === true) || (b.updatedAt ?? 0) - (a.updatedAt ?? 0)).flatMap(([id, info]) => info.cwd ? [{
						id,
						cwd: info.cwd,
						title: info.title
					}] : []);
				},
				getSessionMemoryMode: async (sessionId, signal) => {
					const response = await fetch(`${BASE}/session.memory-mode?${new URLSearchParams({ sessionId })}`, {
						signal,
						cache: "no-store"
					});
					if (!response.ok) throw new Error(`session.memory-mode HTTP ${response.status}`);
					return await response.json();
				},
				setSessionMemoryMode: (sessionId, mode) => fetch(`${BASE}/session.memory-mode?${new URLSearchParams({ sessionId })}`, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ mode })
				}),
				search: async (query, signal) => {
					const response = await fetch(`${BASE}/library.search`, {
						method: "POST",
						signal,
						headers: { "content-type": "application/json" },
						body: JSON.stringify(query)
					});
					if (!response.ok) throw new Error(`library.search HTTP ${String(response.status)}`);
					return await response.json();
				},
				read: async ({ name, scope, cwd }) => {
					const params = new URLSearchParams({
						name,
						scope
					});
					if (cwd !== void 0) params.set("cwd", cwd);
					const response = await fetch(`${BASE}/memory.read?${params}`);
					if (!response.ok) throw new Error(`memory.read HTTP ${String(response.status)}`);
					return await response.json();
				},
				write: (payload) => fetch(`${BASE}/memory.write`, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(payload)
				}),
				del: (payload) => fetch(`${BASE}/memory.delete`, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(payload)
				}),
				importScan: async () => {
					const response = await fetch(`${BASE}/import.claude.scan`, { headers: { "cache-control": "no-store" } });
					if (!response.ok) throw new Error(`import.claude.scan HTTP ${String(response.status)}`);
					return await response.json();
				},
				importApply: (payload) => fetch(`${BASE}/import.claude.apply`, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(payload)
				}),
				auditStats: async (cwd, signal) => {
					const query = cwd === void 0 ? "" : `?${new URLSearchParams({ cwd })}`;
					const response = await fetch(`${BASE}/audit.stats${query}`, {
						signal,
						headers: { "cache-control": "no-store" }
					});
					if (!response.ok) throw new Error(`audit.stats HTTP ${String(response.status)}`);
					return await response.json();
				},
				healthReport: async () => {
					const response = await fetch(`${BASE}/health.report`, { headers: { "cache-control": "no-store" } });
					if (!response.ok) throw new Error(`health.report HTTP ${String(response.status)}`);
					return await response.json();
				},
				dreamProposals: async () => {
					const response = await fetch(`${BASE}/dream.proposals`, { headers: { "cache-control": "no-store" } });
					if (!response.ok) throw new Error(`dream.proposals HTTP ${String(response.status)}`);
					return await response.json();
				},
				dreamApply: (payload) => fetch(`${BASE}/dream.apply`, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(payload)
				}),
				exportAgents: async () => {
					const response = await fetch(`${BASE}/export.agents`, { headers: { "cache-control": "no-store" } });
					if (!response.ok) throw new Error(`export.agents HTTP ${String(response.status)}`);
					return await response.json();
				},
				configGet: async () => {
					const response = await fetch(`${BASE}/config.get`, { headers: { "cache-control": "no-store" } });
					if (!response.ok) throw new Error(`config.get HTTP ${String(response.status)}`);
					return await response.json();
				},
				configSet: (payload) => fetch(`${BASE}/config.set`, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(payload)
				}),
				currentCwd: () => currentCwd(ctx)
			};
		}
		/** 从 sessions 快照解析当前工作区 cwd(#9:多工作区并存时不再取首个)。 */
		function currentCwd(ctx) {
			const byId = ctx.get("sessions")?.list?.getSnapshot?.()?.byId;
			if (byId === void 0) return void 0;
			const rows = Object.values(byId).filter((session) => session.cwd !== void 0 && session.cwd.length > 0);
			if (rows.length === 0) return void 0;
			const running = rows.filter((session) => session.running === true);
			const pool = running.length > 0 ? running : rows;
			pool.sort((a, b) => {
				const delta = (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
				return delta !== 0 ? delta : a.cwd < b.cwd ? -1 : 1;
			});
			return pool[0]?.cwd;
		}
		/** 样式与插件实例一起卸载，热更新时替换旧样式。 */
		function injectPanelCss() {
			if (typeof document === "undefined") return () => {};
			const tagId = "dsh-auto-memory/panel.css";
			document.querySelector("style[data-plugin-css=\"dsh-auto-memory/panel.css\"]")?.remove();
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-auto-memory";
			tag.dataset.pluginCss = tagId;
			tag.textContent = PANEL_CSS;
			document.head.appendChild(tag);
			return () => {
				tag.remove();
			};
		}
		/** 注册侧栏入口与记忆管理面板。 */
		function apply(ctx) {
			ctx.effect(() => ctx.locale.register(NS, {
				zh,
				en
			}), "dsh-auto-memory: dictionaries");
			ctx.effect(injectPanelCss, "dsh-auto-memory: styles");
			const t = ctx.locale.bind(NS);
			ctx.slots.inject("main", () => ctx.slots.register({
				name: "main",
				key: PANEL_ID,
				locale: NS,
				inject: () => memoryFace(ctx)
			}, MemoryPage));
			ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
				name: "sidebar.panellist",
				id: PANEL_ID,
				order: 50,
				label: () => t("panel"),
				locale: NS
			}, MemoryPanelIcon));
		}
		exports.NS = NS;
		exports.PANEL_CSS = PANEL_CSS;
		exports.PANEL_ID = PANEL_ID;
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
