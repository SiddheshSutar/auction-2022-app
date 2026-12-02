import React, { useEffect, useState } from "react";
import "./index.css";
import { Button, Modal } from "react-bootstrap";
import { useDispatch, useSelector } from "react-redux";
import {
    assignteamToPlayer,
    deletePlayer,
    setLocalStorage,
    storeMatches,
    syncFromApi,
} from "../redux/storeSlice";
import {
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
    getPlayers,
    getTeams,
    updatePlayerList,
    updateTeamList,
} from "../services";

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
        <Modal className="text-center" show={show} onHide={() => setShowModal(false)}>
            <Modal.Header className="justify-content-center">
                <Modal.Title className="fs-2">Confirm ?</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                <p className="fs-2">Confirming to buy player?</p>
                <p className="fs-2 fw-bold">
                    <span className="clr-primary">{teamNamePassed}</span> wants:
                </p>
                <p className="fs-2 fw-bold">
                    <span className="clr-secondary">{currentPlayer.Name}</span> for amount:
                </p>
                <p className="fs-2 fw-bold clr-tertiary">{currentBidPrice}</p>
            </Modal.Body>

            <Modal.Footer className="justify-content-center">
                <Button
                    className="fs-2"
                    variant="primary"
                    disabled={isSubmitting}
                    onClick={(e) => handleYes(e)}
                >
                    {isSubmitting ? "Saving..." : "Yes"}
                </Button>
                <Button
                    className="fs-2"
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
            onHide={() => setShowModal(null)}
        >
            <Modal.Header className="justify-content-center">
                <Modal.Title className="fs-2">Confirm ?</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                <p className="fs-2">Confirming to delete</p>
                <p className="fs-2 fw-bold">
                    <span className="clr-primary">{player.Name}</span> from
                </p>
                <p className="fs-2 fw-bold">
                    <span className="clr-secondary">{team.Name}</span>?
                </p>
            </Modal.Body>

            <Modal.Footer className="justify-content-center">
                <Button
                    className="fs-2"
                    variant="primary"
                    disabled={isSubmitting}
                    onClick={() => handleYes({ team, player })}
                >
                    {isSubmitting ? "Deleting..." : "Yes"}
                </Button>
                <Button
                    className="fs-2"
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

            if (isApiMode && boughtTeamId && boughtPlayerId) {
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
            dispatch(deletePlayer({ player, team }));
            dispatch(setLocalStorage());

            if (teamId && playerId && isApiMode) {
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

                    const isBtnDisabled =
                        !currentPlayer ||
                        currentBidPrice <= 0 ||
                        teamBudget - teamSpent < currentBidPrice ||
                        checkFemaleOrSenior({
                            currentTeam: team,
                            currentPlayer,
                        }) ||
                        (Boolean(currentPlayer?.Captain) && alreadyHasCaptain) ||
                        alreadyHasFemale ||
                        (Boolean(currentPlayer?.GameChanger) && alreadyHasGameChanger) ||
                        alreadyBoughtPlayer ||
                        alreadySoldPlayer;

                    const { cantBuyCurrentPlayer: budgetWarning } =
                        calculatePredictedSpend({
                            team,
                            currentPlayer,
                            currentBidPrice,
                        });

                    const cantBuyCurrentPlayer = isBtnDisabled ? false : budgetWarning;

                    return (
                        <div key={teamId} className="main-col team-col pr-0">
                            <div>
                                <div>
                                    <button
                                        type="button"
                                        className={`btn btn-primary team-action-button fs-1dot5 ${team.Color}`}
                                        disabled={isBtnDisabled}
                                        name={team.Name}
                                        style={{
                                            backgroundColor: team.Color,
                                            borderColor: team.Color,
                                        }}
                                        onClick={(e) => handleClickBuyTeam(e, team)}
                                    >
                                        <div className="team-btn-row">
                                            <div className="team-name text-left">
                                                {team.Name}
                                            </div>
                                            <div className="team-coins text-right pl-0">
                                                <div className="rodw">
                                                    <div className="col">
                                                        <div
                                                            className={`${
                                                                cantBuyCurrentPlayer
                                                                    ? "cant-buy"
                                                                    : ""
                                                            }`}
                                                        >
                                                            {cantBuyCurrentPlayer && (
                                                                <span title="This bid price can't be accommodated while filling minimum required squad slots">
                                                                    <img
                                                                        className="warning-icon"
                                                                        src="./Images/warning.svg"
                                                                        width={20}
                                                                        height={20}
                                                                        alt="budget warning"
                                                                    />
                                                                </span>
                                                            )}
                                                            <span className="team-coins-spent">
                                                                {Math.round(teamSpent)}
                                                            </span>
                                                            /
                                                            <span className="team-coins-total">
                                                                {teamBudget}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </button>
                                </div>
                            </div>
                            <div className="team-player-list">
                                <div className="team-players-bg" />
                                <div className="team-players-bg-fill" />
                                <div>
                                    <RenderPlayersAndSlots
                                        team={team}
                                        setDeleteModal={setDeleteModal}
                                    />
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

const RenderPlayersAndSlots = ({ team, setDeleteModal }) => {
    const teamPlayers = Array.isArray(team?.Players) ? team.Players : [];
    const totalSlots = Math.max(MIN_PLAYER_COUNT, teamPlayers.length);

    const renderPlayers = Array.from({ length: totalSlots }, (_, index) =>
        teamPlayers[index] ? teamPlayers[index] : { key: `empty-${index}` }
    );

    return (
        <>
            {renderPlayers.map((player, index) => {
                if (player?.key && String(player.key).startsWith("empty-")) {
                    return (
                        <div
                            key={player.key}
                            className="player-entry empty-row row mx-1"
                        >
                            <div className="player-name col col-10 text-left " />
                            <div className="player-coins col col-2 text-right pl-0" />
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
                        lastName.length < 10
                            ? lastName
                            : `${lastName.substring(0, 10)}...`;

                    return (
                        <div
                            key={`${playerId}-${index}`}
                            className={`player-entry row mx-1 ${
                                player.Gender === "F"
                                    ? "pale-yellow-bg"
                                    : player.Gender === "S"
                                    ? "green-bg"
                                    : ""
                            }`}
                            style={{
                                background: `linear-gradient(90deg, ${
                                    player.Gender === "F"
                                        ? "rgba(252,201,246,0.9)"
                                        : player.Gender === "S"
                                        ? "rgba(131,247,113,0.9)"
                                        : "rgba(255,255,255,0.9)"
                                } 0%, rgba(255,255,255,0.9) 74%, ${team.Color} 100%)`,
                            }}
                        >
                            <div className="player-name col col-10 text-align-left pr-0">
                                <span
                                    className="first-name"
                                    style={{ color: team.Color }}
                                >
                                    {firstName}
                                    <span
                                        className="first-name-bg"
                                        style={{ color: team.Color }}
                                    />
                                </span>
                                {formattedLastName && (
                                    <>
                                        &nbsp;&nbsp;
                                        <span
                                            className={`${
                                                player.Gender === "F"
                                                    ? "female-lastname"
                                                    : ""
                                            }`}
                                        >
                                            {formattedLastName}
                                        </span>
                                    </>
                                )}
                                &nbsp;&nbsp;
                                <span className="icon-wrap">
                                    {player.Captain ? (
                                        <span className="captain" />
                                    ) : player.GameChanger ? (
                                        <span className="star" />
                                    ) : null}
                                </span>
                            </div>
                            <div className="player-coins col col-2 text-right pl-0">
                                {player.SoldFor}
                            </div>
                            <div
                                className="del-btn display-none col col-1"
                                onClick={(e) => {
                                    e.preventDefault();
                                    setDeleteModal({ team, player });
                                }}
                            >
                                X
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
