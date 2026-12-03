import React, { useEffect, useState } from "react";
import "./index.css";
import { Button, Modal } from "react-bootstrap";
import { useDispatch, useSelector } from "react-redux";
import {
    assignteamToPlayer,
    deletePlayer,
    hasValidLocalStorageSnapshot,
    isValidAuctionSnapshot,
    restoreFromSnapshot,
    setLocalStorage,
    storeMatches,
    syncFromApi,
} from "../redux/storeSlice";
import {
    API_BASED_APP,
    MAX_AMOUNT,
    MIN_PLAYER_COUNT,
    calculatePredictedSpend,
    checkFemaleOrSenior,
    generateMatches,
    getEntityId,
    getTeamEligibilityError,
} from "../helpers";
import parse from "html-react-parser";
import players2 from "../externalLists/ListOfPlayersLatest";
import {
    getLocalBackupFile,
    getPlayers,
    getTeams,
    updatePlayerList,
    updateTeamList,
} from "../services";

const isLightHexColor = (hex) => {
    if (!hex || typeof hex !== "string") return false;
    const cleaned = hex.replace("#", "").trim();
    if (cleaned.length !== 6) return false;
    const r = parseInt(cleaned.substring(0, 2), 16);
    const g = parseInt(cleaned.substring(2, 4), 16);
    const b = parseInt(cleaned.substring(4, 6), 16);
    if ([r, g, b].some(Number.isNaN)) return false;
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.62;
};

const ConfirmBuyPlayerModal = ({
    show,
    handleYes,
    handleNo,
    setShowModal,
    teamNamePassed,
    currentBidPrice,
    currentPlayer,
    isSubmitting,
}) => {
    if (!currentPlayer) return null;

    return (
        <Modal
            className="text-center"
            show={show}
            onHide={() => !isSubmitting && setShowModal(false)}
            centered
        >
            <Modal.Header className="justify-content-center">
                <Modal.Title className="fs-2">Confirm Purchase</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                <p className="fs-5 text-secondary mb-2">Confirming to buy player?</p>
                <p className="fs-4 fw-bold mb-1">
                    <span className="clr-primary">{teamNamePassed}</span> acquires
                </p>
                <p className="fs-3 fw-bold mb-2">
                    <span className="clr-secondary">{currentPlayer.Name}</span>
                </p>
                <p className="fs-2 fw-bold clr-tertiary mb-0">{currentBidPrice}</p>
            </Modal.Body>

            <Modal.Footer className="justify-content-center">
                <Button
                    variant="primary"
                    disabled={isSubmitting}
                    onClick={(e) => handleYes(e)}
                >
                    {isSubmitting ? "Saving..." : "Yes"}
                </Button>
                <Button
                    variant="secondary"
                    disabled={isSubmitting}
                    onClick={handleNo}
                >
                    No
                </Button>
            </Modal.Footer>
        </Modal>
    );
};

const ConfirmDeletePlayerModal = ({
    show,
    handleYes,
    handleNo,
    setShowModal,
    isSubmitting,
}) => {
    const team = show?.team;
    const player = show?.player;

    if (!team || !player) return null;

    return (
        <Modal
            className="text-center"
            show={Boolean(show)}
            onHide={() => !isSubmitting && setShowModal(null)}
            centered
        >
            <Modal.Header className="justify-content-center">
                <Modal.Title className="fs-2">Remove Player?</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                <p className="fs-5 text-secondary mb-2">Confirming to delete</p>
                <p className="fs-3 fw-bold mb-1">
                    <span className="clr-primary">{player.Name}</span>
                </p>
                <p className="fs-5 mb-0">
                    from <span className="clr-secondary fw-bold">{team.Name}</span>?
                </p>
            </Modal.Body>

            <Modal.Footer className="justify-content-center">
                <Button
                    variant="primary"
                    disabled={isSubmitting}
                    onClick={() => handleYes({ team, player })}
                >
                    {isSubmitting ? "Deleting..." : "Yes"}
                </Button>
                <Button
                    variant="secondary"
                    disabled={isSubmitting}
                    onClick={handleNo}
                >
                    No
                </Button>
            </Modal.Footer>
        </Modal>
    );
};

const MatchListModal = ({ show, setShowModal }) => {
    const { storedMatches, initialTeamList } = useSelector((state) => state.store);

    const [matches, setMatches] = useState(() =>
        storedMatches.length > 0
            ? storedMatches
            : generateMatches(null, initialTeamList)
    );

    const dispatch = useDispatch();

    useEffect(() => {
        return () => {
            dispatch(storeMatches(matches));
        };
    }, [matches, dispatch]);

    return (
        <Modal
            size="xl"
            className="text-center"
            show={Boolean(show)}
            onHide={() => setShowModal(false)}
            centered
        >
            <Modal.Header className="justify-content-center">
                <Modal.Title className="fs-2">List of matches</Modal.Title>
                <button
                    type="button"
                    className="btn btn-link refresh-link"
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setMatches(generateMatches(matches, initialTeamList));
                    }}
                >
                    Regenerate..
                </button>
            </Modal.Header>

            <Modal.Body>
                <div className="matches-row">
                    {matches.map((item, index) => (
                        <div className="matches-col" key={index}>
                            <div className="matches-col-index">{index + 1}.</div>&nbsp;
                            {parse(item)}
                        </div>
                    ))}
                </div>
            </Modal.Body>
        </Modal>
    );
};

const CaptainsModal = ({ show, setShowModal }) => {
    const [captains, setCaptains] = useState(() =>
        players2
            .filter((item) => item.Captain)
            .map((item) => ({ ...item, show: false }))
    );

    return (
        <Modal
            size="xl"
            className="text-center"
            show={Boolean(show)}
            onHide={() => setShowModal(false)}
            centered
        >
            <Modal.Header className="justify-content-center">
                <Modal.Title className="fs-2">Select Captains</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                <div className="matches-row">
                    <div className="captains-row">
                        {captains.map((captain, index) => (
                            <div
                                className={`cap cap-show ${captain.show ? "show" : ""}`}
                                key={captain.Name || index}
                                onClick={() => {
                                    setCaptains((prev) =>
                                        prev.map((item) =>
                                            item.Name === captain.Name
                                                ? { ...item, show: !item.show }
                                                : item
                                        )
                                    );
                                }}
                            >
                                {captain.Name}
                            </div>
                        ))}
                    </div>
                </div>
            </Modal.Body>
        </Modal>
    );
};

const TeamButtons = () => {
    const [showModal, setShowModal] = useState(false);
    const [openDeleteModal, setDeleteModal] = useState(null);
    const [openMatchListModal, toggleMatchListModal] = useState(false);
    const [openCaptainsModal, toggleCaptainsModal] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const currentPlayer = useSelector((state) => state.store.currentPlayer);
    const currentTeamList = useSelector((state) => state.store.initialTeamList);
    const currentBidPrice = useSelector((state) => state.store.currentBidPrice);
    const isApiMode = useSelector((state) => state.store.isApiMode);

    const [teamClicked, setTeamClicked] = useState(null);
    const [teamIdClicked, setTeamIdClicked] = useState(null);
    const [teamClickedObj, setTeamClickedObj] = useState(null);

    const dispatch = useDispatch();

    const handleClickBuyTeam = (e, teamObj) => {
        if (!currentPlayer) return;
        setTeamClickedObj(teamObj);
        setTeamClicked(teamObj.TeamName || teamObj.Name);
        setTeamIdClicked(getEntityId(teamObj));
        setShowModal(true);
    };

    const handleBuyPlayer = async () => {
        if (isSubmitting || !teamClickedObj || !currentPlayer) return;

        const eligibilityError = getTeamEligibilityError({
            team: teamClickedObj,
            player: currentPlayer,
            bidPrice: currentBidPrice,
            allTeams: currentTeamList,
        });

        if (eligibilityError) {
            alert(eligibilityError);
            setShowModal(false);
            return;
        }

        setIsSubmitting(true);
        const boughtPlayer = currentPlayer;
        const boughtTeam = teamClickedObj;
        const price = currentBidPrice;
        const boughtPlayerId = getEntityId(boughtPlayer);
        const boughtTeamId = teamIdClicked || getEntityId(boughtTeam);

        try {
            dispatch(
                assignteamToPlayer({
                    teamId: boughtTeamId,
                    teamClicked: boughtTeam.Name,
                    currentPlayer: boughtPlayer,
                    bidPrice: price,
                })
            );
            dispatch(setLocalStorage());

            if (API_BASED_APP && isApiMode && boughtTeamId && boughtPlayerId) {
                await updateTeamList({
                    data: [
                        {
                            singlePlayer: true,
                            teamId: boughtTeamId,
                            playerId: boughtPlayerId,
                            Amount_Used: (Number(boughtTeam.Amount_Used) || 0) + price,
                        },
                    ],
                });
                await updatePlayerList({
                    data: [
                        {
                            _id: boughtPlayerId,
                            SoldFor: price,
                            pending: false,
                        },
                    ],
                });

                const [teamsResp, playersResp] = await Promise.all([
                    getTeams(),
                    getPlayers(),
                ]);

                if (teamsResp?.success || playersResp?.success) {
                    dispatch(
                        syncFromApi({
                            teams: teamsResp?.success ? teamsResp.data : undefined,
                            players: playersResp?.success ? playersResp.data : undefined,
                        })
                    );
                    dispatch(setLocalStorage());
                }
            }
        } catch (error) {
            console.error("Error while buying player:", error);
        } finally {
            setIsSubmitting(false);
            setShowModal(false);
        }
    };

    const handleDeletePlayer = async ({ player, team }) => {
        if (isSubmitting || !team || !player) return;

        setIsSubmitting(true);
        const teamId = getEntityId(team);
        const playerId = getEntityId(player);
        const refundAmount = Number(player.SoldFor) || 0;
        const updatedAmountUsed = Math.max(
            0,
            (Number(team.Amount_Used) || 0) - refundAmount
        );

        try {
            // In local mode, if localStorage was cleared before adding a player back,
            // recover from the 2nd-level local JSON backup file first
            if (!API_BASED_APP && !hasValidLocalStorageSnapshot()) {
                const backupResp = await getLocalBackupFile();
                if (backupResp?.success && isValidAuctionSnapshot(backupResp.data)) {
                    dispatch(
                        restoreFromSnapshot({
                            snapshot: backupResp.data,
                            source: "local JSON backup file",
                            silent: true,
                        })
                    );
                }
            }

            dispatch(deletePlayer({ player, team }));
            dispatch(setLocalStorage());

            if (API_BASED_APP && teamId && playerId && isApiMode) {
                await updateTeamList({
                    data: [
                        {
                            singlePlayer: true,
                            playerDeleteFlow: true,
                            teamId,
                            playerId,
                            Amount_Used: updatedAmountUsed,
                        },
                    ],
                });
                await updatePlayerList({
                    data: [
                        {
                            _id: playerId,
                            SoldFor: 0,
                            pending: false,
                        },
                    ],
                });

                const [teamsResp, playersResp] = await Promise.all([
                    getTeams(),
                    getPlayers(),
                ]);

                if (teamsResp?.success || playersResp?.success) {
                    dispatch(
                        syncFromApi({
                            teams: teamsResp?.success ? teamsResp.data : undefined,
                            players: playersResp?.success ? playersResp.data : undefined,
                        })
                    );
                    dispatch(setLocalStorage());
                }
            }
        } catch (error) {
            console.error("Error while deleting player:", error);
        } finally {
            setIsSubmitting(false);
            setDeleteModal(null);
        }
    };

    useEffect(() => {
        if (!showModal) {
            setTeamClicked(null);
            setTeamIdClicked(null);
            setTeamClickedObj(null);
        }
    }, [showModal]);

    return (
        <div className="container-tb right-c team-buttons-cntr">
            {showModal && (
                <ConfirmBuyPlayerModal
                    show={showModal}
                    handleYes={handleBuyPlayer}
                    handleNo={() => setShowModal(false)}
                    setShowModal={setShowModal}
                    currentBidPrice={currentBidPrice}
                    teamNamePassed={teamClicked}
                    currentPlayer={currentPlayer}
                    isSubmitting={isSubmitting}
                />
            )}
            {Boolean(openDeleteModal) && (
                <ConfirmDeletePlayerModal
                    show={openDeleteModal}
                    handleYes={handleDeletePlayer}
                    handleNo={() => setDeleteModal(null)}
                    setShowModal={setDeleteModal}
                    isSubmitting={isSubmitting}
                />
            )}
            {openMatchListModal && (
                <MatchListModal
                    show={openMatchListModal}
                    setShowModal={toggleMatchListModal}
                />
            )}
            {openCaptainsModal && (
                <CaptainsModal
                    show={openCaptainsModal}
                    setShowModal={toggleCaptainsModal}
                />
            )}

            <div className="team-buttons">
                {currentTeamList.map((team) => {
                    const teamId = getEntityId(team) || team.Name;
                    const teamPlayers = Array.isArray(team.Players) ? team.Players : [];
                    const teamBudget = Number(team.Amount_Assigned) || MAX_AMOUNT;
                    const teamSpent = Math.max(0, Number(team.Amount_Used) || 0);
                    const remainingBudget = Math.max(0, teamBudget - teamSpent);
                    const spentPct = Math.min(100, Math.round((teamSpent / teamBudget) * 100));

                    const isLightBg = isLightHexColor(team.Color);
                    const headerTextColor = isLightBg ? "#0b1120" : "#ffffff";

                    const currentPlayerId = getEntityId(currentPlayer);
                    const alreadySoldPlayer = Boolean(
                        currentPlayer && Number(currentPlayer.SoldFor) > 0
                    );
                    const alreadyHasCaptain = teamPlayers.some((obj) => obj?.Captain);
                    const alreadyHasFemale =
                        currentPlayer?.Gender === "F" &&
                        teamPlayers.some((obj) => obj?.Gender === "F");
                    const alreadyHasGameChanger = teamPlayers.some(
                        (obj) => obj?.GameChanger
                    );
                    const alreadyBoughtPlayer =
                        Boolean(currentPlayerId) &&
                        teamPlayers.some((obj) => getEntityId(obj) === currentPlayerId);

                    const isRoleOrStateBlocked =
                        !currentPlayer ||
                        currentBidPrice <= 0 ||
                        checkFemaleOrSenior({
                            currentTeam: team,
                            currentPlayer,
                        }) ||
                        (Boolean(currentPlayer?.Captain) && alreadyHasCaptain) ||
                        alreadyHasFemale ||
                        (Boolean(currentPlayer?.GameChanger) && alreadyHasGameChanger) ||
                        alreadyBoughtPlayer ||
                        alreadySoldPlayer;

                    const isDirectlyOverBudget =
                        Boolean(currentPlayer) &&
                        currentBidPrice > 0 &&
                        teamBudget - teamSpent < currentBidPrice;

                    const isBtnDisabled = isRoleOrStateBlocked || isDirectlyOverBudget;

                    const { cantBuyCurrentPlayer: budgetWarning } =
                        calculatePredictedSpend({
                            team,
                            currentPlayer,
                            currentBidPrice,
                        });

                    const cantBuyCurrentPlayer =
                        !isRoleOrStateBlocked && (isDirectlyOverBudget || budgetWarning);

                    const budgetWarningTooltip = isDirectlyOverBudget
                        ? `Over budget: bid (${currentBidPrice}) exceeds remaining balance (${Math.round(
                            remainingBudget
                        )})`
                        : "This bid price can't be accommodated while filling minimum required squad slots";

                    return (
                            <div
                                key={teamId}
                                className="main-col team-col"
                                title={cantBuyCurrentPlayer ? budgetWarningTooltip : undefined}
                            >
                                <button
                                    type="button"
                                    className="btn team-action-button"
                                    disabled={isBtnDisabled}
                                    name={team.Name}
                                    style={{
                                        backgroundColor: team.Color,
                                        color: headerTextColor,
                                    }}
                                    onClick={(e) => handleClickBuyTeam(e, team)}
                                >
                                    <div className="team-btn-row">
                                        <div className="team-header-left">
                                            <div className="team-name-line">
                                                <span className="team-name">{team.Name}</span>
                                                <span
                                                    className="team-squad-count"
                                                    style={{
                                                        color: headerTextColor,
                                                        backgroundColor: isLightBg
                                                            ? "rgba(0,0,0,0.12)"
                                                            : "rgba(0,0,0,0.28)",
                                                    }}
                                                >
                                                    {teamPlayers.length}/{MIN_PLAYER_COUNT}
                                                </span>
                                            </div>
                                            {team.TeamName && (
                                                <span className="team-subtitle">{team.TeamName}</span>
                                            )}
                                        </div>

                                        <div className="team-coins">
                                            <div
                                                className={`team-coins-main ${cantBuyCurrentPlayer ? "cant-buy" : ""
                                                    }`}
                                            >
                                                {cantBuyCurrentPlayer && (
                                                <span title={budgetWarningTooltip}>
                                                    <img
                                                        className="warning-icon"
                                                        src="./Images/warning.svg"
                                                        width={18}
                                                        height={18}
                                                        alt="budget warning"
                                                    />
                                                </span>
                                            )}
                                            <span className="team-coins-spent">
                                                {Math.round(teamSpent)}
                                            </span>
                                            <span className="team-coins-total">
                                                /{teamBudget}
                                            </span>
                                        </div>
                                        <div className="team-coins-left">
                                            {Math.round(remainingBudget)} left
                                        </div>
                                    </div>
                                        </div>

                                        <div className="team-budget-bar">
                                            <div
                                                className="team-budget-bar-fill"
                                                style={{
                                                    width: `${spentPct}%`,
                                                    backgroundColor: isLightBg
                                                        ? "rgba(11, 17, 32, 0.55)"
                                                        : "rgba(255, 255, 255, 0.78)",
                                                }}
                                            />
                                        </div>
                                </button>

                                <div className="team-player-list">
                                    {team.Logo && (
                                        <div
                                            className="team-logo-backdrop"
                                            style={{ backgroundImage: `url("${team.Logo}")` }}
                                            aria-hidden="true"
                                        />
                                    )}
                                    <RenderPlayersAndSlots
                                        team={team}
                                        isLightBg={isLightBg}
                                        headerTextColor={headerTextColor}
                                        setDeleteModal={setDeleteModal}
                                    />
                                </div>
                            </div>
                            );
                })}
                        </div>
        </div>
            );
};

            const RenderPlayersAndSlots = ({team, isLightBg, headerTextColor, setDeleteModal}) => {
    const teamPlayers = Array.isArray(team?.Players) ? team.Players : [];
            const totalSlots = Math.max(MIN_PLAYER_COUNT, teamPlayers.length);

            const renderPlayers = Array.from({length: totalSlots }, (_, index) =>
            teamPlayers[index] ? teamPlayers[index] : {key: `empty-${index}` }
            );

            return (
            <>
                {renderPlayers.map((player, index) => {
                    if (player?.key && String(player.key).startsWith("empty-")) {
                        return (
                            <div key={player.key} className="player-entry empty-row">
                                <span>Open Slot {index + 1}</span>
                                <span>&mdash;</span>
                            </div>
                        );
                    }

                    const playerId = getEntityId(player);
                    if (playerId) {
                        const nameParts = String(player.Name || "")
                            .trim()
                            .split(/\s+/)
                            .filter(Boolean);
                        const firstName = nameParts[0] || "";
                        const lastName = nameParts.slice(1).join(" ");
                        const formattedLastName =
                            lastName.length < 12
                                ? lastName
                                : `${lastName.substring(0, 12)}...`;

                        const rowClass =
                            player.Gender === "F"
                                ? "female-row"
                                : player.Gender === "S"
                                    ? "senior-row"
                                    : "";

                        return (
                            <div
                                key={`${playerId}-${index}`}
                                className={`player-entry ${rowClass}`}
                                style={{ borderLeftColor: team.Color }}
                            >
                                <div className="player-name">
                                    <span className="first-name">{firstName}</span>
                                    {formattedLastName && (
                                        <span className="last-name">{formattedLastName}</span>
                                    )}
                                    <span className="icon-wrap">
                                        {player.Captain ? (
                                            <span className="captain-badge" title="Captain">
                                                C
                                            </span>
                                        ) : player.GameChanger ? (
                                            <span className="gc-badge" title="Game Changer">
                                                &#9733;
                                            </span>
                                        ) : null}
                                    </span>
                                </div>

                                <div className="player-right">
                                    <span
                                        className="player-coins"
                                        style={{
                                            backgroundColor: isLightBg
                                                ? team.Color
                                                : `${team.Color}cc`,
                                            color: headerTextColor,
                                        }}
                                    >
                                        {player.SoldFor}
                                    </span>
                                    <button
                                        type="button"
                                        className="del-btn"
                                        title={`Remove ${player.Name}`}
                                        aria-label={`Remove ${player.Name}`}
                                        onClick={(e) => {
                                            e.preventDefault();
                                            setDeleteModal({ team, player });
                                        }}
                                    >
                                        &times;
                                    </button>
                                </div>
                            </div>
                        );
                    }

                    return null;
                })}
            </>
            );
};

            export default TeamButtons;
