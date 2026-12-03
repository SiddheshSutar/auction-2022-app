import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "react-bootstrap";
import { useDispatch, useSelector } from "react-redux";
import { API_BASED_APP, getEntityId, isPlayerSold } from "../../helpers";
import {
    hasValidLocalStorageSnapshot,
    isValidAuctionSnapshot,
    restoreFromSnapshot,
    selectPlayerForAuction,
    setLocalStorage,
} from "../../redux/storeSlice";
import { getLocalBackupFile } from "../../services";
import styles from "./index.module.css";

const FILTER_OPTIONS = [
    {
        key: "ALL",
        label: "All",
        shortcutKey: "a",
        shortcutHint: "Alt+A",
        matches: () => true,
    },
    {
        key: "C",
        label: "Captain",
        shortcutKey: "c",
        shortcutHint: "Alt+C / c:",
        matches: (player) => Boolean(player?.Captain),
    },
    {
        key: "F",
        label: "Female",
        shortcutKey: "f",
        shortcutHint: "Alt+F / f:",
        matches: (player) => player?.Gender === "F",
    },
    {
        key: "S",
        label: "Senior",
        shortcutKey: "s",
        shortcutHint: "Alt+S / s:",
        matches: (player) => player?.Gender === "S",
    },
];

const parseQueryShortcut = (rawQuery) => {
    const trimmedStart = rawQuery.trimStart();
    const match = trimmedStart.match(/^\/?([cfs]):\s*(.*)$/i);
    if (match) {
        return {
            prefixFilter: match[1].toUpperCase(),
            nameQuery: match[2].trim().toLowerCase(),
        };
    }
    return {
        prefixFilter: null,
        nameQuery: rawQuery.trim().toLowerCase(),
    };
};

const getBadges = (player, pendingIds, sold) => {
    const badges = [];
    if (sold) {
        badges.push({ label: "Sold", variant: "sold" });
    }
    if (player.Captain) badges.push({ label: "Captain", variant: "captain" });
    if (player.GameChanger) badges.push({ label: "GC", variant: "gc" });
    if (player.Owner) badges.push({ label: "Owner", variant: "owner" });
    if (player.Gender === "F") badges.push({ label: "F", variant: "female" });
    if (player.Gender === "S") badges.push({ label: "S", variant: "senior" });
    if (!sold && pendingIds.has(getEntityId(player))) {
        badges.push({ label: "Pending", variant: "pending" });
    }
    return badges;
};

const findNextSelectableIndex = (items, startIndex, direction) => {
    if (!items.length) return -1;
    const len = items.length;
    for (let step = 0; step < len; step++) {
        const idx = (startIndex + direction * step + len * len) % len;
        if (!items[idx].isSold) return idx;
    }
    return -1;
};

const PlayerSearchAutocomplete = () => {
    const dispatch = useDispatch();
    const {
        allPlayers,
        initialPlayerList,
        initialTeamList,
        soldPlayers,
        pendingPlayers,
        currentPlayer,
    } = useSelector((state) => state.store);

    const [query, setQuery] = useState("");
    const [activeFilter, setActiveFilter] = useState("ALL");
    const [isOpen, setIsOpen] = useState(false);
    const [highlightedIndex, setHighlightedIndex] = useState(-1);
    const modalInputRef = useRef(null);

    const pendingIds = useMemo(
        () => new Set((pendingPlayers || []).map((p) => getEntityId(p))),
        [pendingPlayers]
    );

    const playersWithStatus = useMemo(() => {
        const source =
            Array.isArray(allPlayers) && allPlayers.length > 0
                ? allPlayers
                : initialPlayerList;

        const mapped = source.map((player) => ({
            player,
            isSold: isPlayerSold(player, soldPlayers, initialTeamList),
        }));

        // Keep unsold players at the top and sold players below them
        return [
            ...mapped.filter((item) => !item.isSold),
            ...mapped.filter((item) => item.isSold),
        ];
    }, [allPlayers, initialPlayerList, soldPlayers, initialTeamList]);

    const unsoldCount = useMemo(
        () => playersWithStatus.filter((item) => !item.isSold).length,
        [playersWithStatus]
    );

    const categoryCounts = useMemo(() => {
        const counts = { ALL: 0, C: 0, F: 0, S: 0 };
        for (const { player, isSold } of playersWithStatus) {
            if (isSold) continue;
            counts.ALL++;
            if (player.Captain) counts.C++;
            if (player.Gender === "F") counts.F++;
            if (player.Gender === "S") counts.S++;
        }
        return counts;
    }, [playersWithStatus]);

    const { prefixFilter, nameQuery } = useMemo(
        () => parseQueryShortcut(query),
        [query]
    );

    const effectiveFilterKey = prefixFilter || activeFilter;

    const categoryFilteredItems = useMemo(() => {
        const filterObj =
            FILTER_OPTIONS.find((opt) => opt.key === effectiveFilterKey) ||
            FILTER_OPTIONS[0];
        return playersWithStatus.filter(({ player }) => filterObj.matches(player));
    }, [playersWithStatus, effectiveFilterKey]);

    const filteredItems = useMemo(() => {
        if (!nameQuery) return categoryFilteredItems;
        return categoryFilteredItems.filter(({ player }) =>
            String(player.Name || "")
                .toLowerCase()
                .includes(nameQuery)
        );
    }, [categoryFilteredItems, nameQuery]);

    const focusModalInput = useCallback(() => {
        if (modalInputRef.current) {
            modalInputRef.current.focus();
        }
    }, []);

    const applyFilterShortcut = useCallback(
        (filterKey, toggle = true) => {
            setActiveFilter((prev) =>
                toggle && prev === filterKey && filterKey !== "ALL" ? "ALL" : filterKey
            );
            setIsOpen(true);
            setTimeout(focusModalInput, 0);
        },
        [focusModalInput]
    );

    // Global keyboard shortcuts: Alt+C (Captain), Alt+F (Female), Alt+S (Senior), Alt+A (All)
    useEffect(() => {
        const handleGlobalKeyDown = (event) => {
            if (!event.altKey || event.ctrlKey || event.metaKey) return;
            const key = String(event.key || "").toLowerCase();
            const matched = FILTER_OPTIONS.find((opt) => opt.shortcutKey === key);
            if (!matched) return;

            event.preventDefault();
            applyFilterShortcut(matched.key, true);
        };

        window.addEventListener("keydown", handleGlobalKeyDown);
        return () => window.removeEventListener("keydown", handleGlobalKeyDown);
    }, [applyFilterShortcut]);

    // Highlight first selectable (unsold) player whenever list changes
    useEffect(() => {
        const firstUnsoldIdx = filteredItems.findIndex((item) => !item.isSold);
        setHighlightedIndex(firstUnsoldIdx);
    }, [query, effectiveFilterKey, filteredItems]);

    // If localStorage was cleared mid-session in local mode, check 2nd-level backup when opening search
    useEffect(() => {
        if (!isOpen || API_BASED_APP || hasValidLocalStorageSnapshot()) return;
        let cancelled = false;
        getLocalBackupFile().then((backupResp) => {
            if (
                !cancelled &&
                backupResp?.success &&
                isValidAuctionSnapshot(backupResp.data)
            ) {
                dispatch(
                    restoreFromSnapshot({
                        snapshot: backupResp.data,
                        source: "local JSON backup file",
                        silent: true,
                    })
                );
            }
        });
        return () => {
            cancelled = true;
        };
    }, [isOpen, dispatch]);

    const handleSelectPlayer = (item) => {
        if (!item || item.isSold) return;
        const playerId = getEntityId(item.player);
        if (!playerId) return;

        dispatch(selectPlayerForAuction(playerId));
        dispatch(setLocalStorage());
        setQuery("");
        setIsOpen(false);
    };

    const handleKeyDown = (e) => {
        if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            setIsOpen(true);
            return;
        }

        if (e.key === "ArrowDown") {
            e.preventDefault();
            const start = highlightedIndex >= 0 ? highlightedIndex + 1 : 0;
            setHighlightedIndex(findNextSelectableIndex(filteredItems, start, 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            const start =
                highlightedIndex >= 0 ? highlightedIndex - 1 : filteredItems.length - 1;
            setHighlightedIndex(findNextSelectableIndex(filteredItems, start, -1));
        } else if (e.key === "Enter") {
            e.preventDefault();
            const candidate = filteredItems[highlightedIndex];
            if (isOpen && candidate && !candidate.isSold) {
                handleSelectPlayer(candidate);
            }
        } else if (e.key === "Escape") {
            setIsOpen(false);
        }
    };

    const currentPlayerId = getEntityId(currentPlayer);
    const activeFilterMeta =
        FILTER_OPTIONS.find((opt) => opt.key === effectiveFilterKey) ||
        FILTER_OPTIONS[0];
    const categoryUnsoldCount = categoryCounts[effectiveFilterKey] ?? 0;

    const placeholderText =
        unsoldCount === 0
            ? "All players sold (search to view status)..."
            : effectiveFilterKey === "ALL"
                ? `Search player (${unsoldCount} unsold)`
                : `Search ${activeFilterMeta.label} (${categoryUnsoldCount} unsold)...`;

    const renderFilterBar = () => (
        <div className={styles.filterBar} role="group" aria-label="Player category filters">
            {FILTER_OPTIONS.map((option) => {
                const isActive = effectiveFilterKey === option.key;
                const count = categoryCounts[option.key] ?? 0;

                return (
                    <button
                        key={option.key}
                        type="button"
                        className={`${styles.filterChip} ${styles[`chip_${option.key.toLowerCase()}`] || ""
                            } ${isActive ? styles.filterChipActive : ""}`}
                        aria-pressed={isActive}
                        title={`Filter ${option.label} players (${option.shortcutHint})`}
                        onClick={() => applyFilterShortcut(option.key, true)}
                    >
                        <span>{option.label}</span>
                        <span className={styles.chipCount}>{count}</span>
                        {option.key !== "ALL" && (
                            <kbd className={styles.shortcutKbd}>{option.key}</kbd>
                        )}
                    </button>
                );
            })}
        </div>
    );

    return (
        <div className={styles.searchWrapper}>
            {/* Left-panel quick filter chips & trigger bar */}
            <div aria-hidden={isOpen}>
                {renderFilterBar()}

                <div className={styles.inputRow}>
                    <span className={styles.searchIcon} aria-hidden="true">
                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        >
                            <circle cx="11" cy="11" r="8" />
                            <path d="m21 21-4.3-4.3" />
                        </svg>
                    </span>
                    <input
                        type="text"
                        className={styles.searchInput}
                        aria-label="Search player for auction"
                        placeholder={placeholderText}
                        value={query}
                        onClick={() => {
                            setIsOpen(true);
                            setTimeout(focusModalInput, 0);
                        }}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setIsOpen(true);
                        }}
                        onKeyDown={handleKeyDown}
                    />
                    {(query || activeFilter !== "ALL") && (
                        <button
                            type="button"
                            className={styles.clearBtn}
                            aria-label="Clear search and filter"
                            title="Clear search & filter"
                            onClick={() => {
                                setQuery("");
                                setActiveFilter("ALL");
                            }}
                        >
                            &times;
                        </button>
                    )}
                </div>
            </div>

            {/* Centered Player Search Modal */}
            <Modal
                show={isOpen}
                onHide={() => setIsOpen(false)}
                onEntered={focusModalInput}
                restoreFocus={false}
                centered
                dialogClassName={styles.searchModalDialog}
                contentClassName={styles.searchModalContent}
            >
                <Modal.Header closeButton closeVariant="white" className={styles.modalHeader}>
                    <div className={styles.modalTitleRow}>
                        <Modal.Title className={styles.modalTitle}>
                            Select Player for Auction
                        </Modal.Title>
                        <span className={styles.modalCountBadge}>
                            {unsoldCount} Unsold
                        </span>
                    </div>
                </Modal.Header>

                <Modal.Body className={styles.modalBody}>
                    {renderFilterBar()}

                    <div className={styles.inputRow}>
                        <span className={styles.searchIcon} aria-hidden="true">
                            <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <circle cx="11" cy="11" r="8" />
                                <path d="m21 21-4.3-4.3" />
                            </svg>
                        </span>
                        <input
                            ref={modalInputRef}
                            type="text"
                            className={styles.searchInput}
                            aria-label="Filter players by name"
                            placeholder={placeholderText}
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            onKeyDown={handleKeyDown}
                        />
                        {(query || activeFilter !== "ALL") && (
                            <button
                                type="button"
                                className={styles.clearBtn}
                                aria-label="Clear modal search and filter"
                                title="Clear search & filter"
                                onClick={() => {
                                    setQuery("");
                                    setActiveFilter("ALL");
                                    focusModalInput();
                                }}
                            >
                                &times;
                            </button>
                        )}
                    </div>

                    <ul className={styles.modalList} role="listbox">
                        {filteredItems.length === 0 ? (
                            <li className={styles.emptyItem}>
                                {nameQuery
                                    ? `No ${effectiveFilterKey === "ALL"
                                        ? ""
                                        : `${activeFilterMeta.label} `
                                    }players match "${nameQuery}"`
                                    : `No ${activeFilterMeta.label} players available`}
                            </li>
                        ) : (
                            filteredItems.map((item, index) => {
                                const { player, isSold } = item;
                                const id = getEntityId(player);
                                const isSelected = !isSold && id === currentPlayerId;
                                const isHighlighted = !isSold && index === highlightedIndex;
                                const badges = getBadges(player, pendingIds, isSold);

                                return (
                                    <li
                                        key={id}
                                        role="option"
                                        aria-selected={isSelected}
                                        aria-disabled={isSold}
                                        title={
                                            isSold
                                                ? `${player.Name} — Sold${Number(player.SoldFor) > 0
                                                    ? ` for ${player.SoldFor}`
                                                    : ""
                                                }`
                                                : player.Name
                                        }
                                        className={`${styles.dropdownItem} ${isSold ? styles.soldItem : ""
                                            } ${isHighlighted ? styles.highlighted : ""} ${isSelected ? styles.activePlayer : ""
                                            }`}
                                        onMouseEnter={() => {
                                            if (!isSold) setHighlightedIndex(index);
                                        }}
                                        onMouseDown={(e) => {
                                            e.preventDefault();
                                            if (!isSold) {
                                                handleSelectPlayer(item);
                                            }
                                        }}
                                    >
                                        <span className={styles.playerName}>
                                            {player.Name}
                                        </span>
                                        <span className={styles.badgeGroup}>
                                            {badges.map((badge) => (
                                                <span
                                                    key={badge.label}
                                                    className={`${styles.badge} ${styles[`badge_${badge.variant}`]
                                                        }`}
                                                >
                                                    {badge.label}
                                                </span>
                                            ))}
                                        </span>
                                    </li>
                                );
                            })
                        )}
                    </ul>

                    <div className={styles.modalHintBar}>
                        <span>&uarr;&darr; Navigate</span>
                        <span>&bull;</span>
                        <span>Enter Select</span>
                        <span>&bull;</span>
                        <span>Alt+C / F / S Filter</span>
                        <span>&bull;</span>
                        <span>Esc Close</span>
                    </div>
                </Modal.Body>
            </Modal>
        </div>
    );
};

export default PlayerSearchAutocomplete;
