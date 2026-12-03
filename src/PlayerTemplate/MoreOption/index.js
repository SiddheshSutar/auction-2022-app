import { useState } from 'react';
import styles from './index.module.css';
import { Button, Form, Modal } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import {
    API_BASED_APP,
    DEFAULT_BID_PRICE,
    MAX_AMOUNT,
    MAX_BID_PRICE,
    checkIfBought,
    getEntityId,
} from '../../helpers';
import {
    handleDirectPlayerAdd,
    setLocalStorage,
    syncFromApi,
} from '../../redux/storeSlice';
import { getPlayers, getTeams, updatePlayerList, updateTeamList } from '../../services';

const AssignDirectModal = ({ show, setShowModal }) => {
    const {
        initialPlayerList,
        allPlayers,
        initialTeamList,
        soldPlayers,
        isApiMode,
    } = useSelector((state) => state.store);
    const dispatch = useDispatch();

    const masterPlayers =
        Array.isArray(allPlayers) && allPlayers.length > 0
            ? allPlayers
            : initialPlayerList;

    const playersToShow = masterPlayers.filter((item) => {
        const id = getEntityId(item);
        if (!id) return false;
        if (Number(item.SoldFor) > 0) return false;
        if (soldPlayers.some((soldPlrObj) => getEntityId(soldPlrObj) === id)) return false;
        if (checkIfBought(item, initialTeamList)) return false;
        return true;
    });

    const [selectedPlayerId, setSelectedPlayerId] = useState('');
    const [selectedPlayerObj, setSelectedPlayerObj] = useState(null);
    const [selectedTeamId, setSelectedTeamId] = useState('');
    const [selectedTeamObj, setSelectedTeamObj] = useState(null);
    const [soldFor, setSoldFor] = useState(String(DEFAULT_BID_PRICE));
    const [isSubmitting, setIsSubmitting] = useState(false);

    const selectedTeamAmountUsed = Number(selectedTeamObj?.Amount_Used) || 0;
    const selectedTeamMaxBudget = Number(selectedTeamObj?.Amount_Assigned) || MAX_AMOUNT;
    const availableBalance = selectedTeamMaxBudget - selectedTeamAmountUsed;
    const maxAllowedPrice = Math.min(availableBalance, MAX_BID_PRICE);
    const numericSoldFor = Number(soldFor);
    const isPriceValid = Number.isFinite(numericSoldFor) && numericSoldFor > 0;
    const exceedsMaxBid = isPriceValid && numericSoldFor > MAX_BID_PRICE;
    const canBuyPlayer = isPriceValid && numericSoldFor <= maxAllowedPrice;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;

        if (!selectedPlayerId || !selectedTeamId || !canBuyPlayer) {
            return;
        }

        setIsSubmitting(true);
        const finalPrice = Math.round(numericSoldFor);

        try {
            dispatch(
                handleDirectPlayerAdd({
                    selectedTeamId,
                    selectedPlayerId,
                    soldFor: finalPrice,
                })
            );
            dispatch(setLocalStorage());

            if (API_BASED_APP && isApiMode && selectedTeamObj && selectedPlayerObj) {
                const teamId = getEntityId(selectedTeamObj);
                const playerId = getEntityId(selectedPlayerObj);

                if (teamId && playerId) {
                    await updateTeamList({
                        data: [
                            {
                                singlePlayer: true,
                                teamId,
                                playerId,
                                Amount_Used: selectedTeamAmountUsed + finalPrice,
                            },
                        ],
                    });
                    await updatePlayerList({
                        data: [
                            {
                                _id: playerId,
                                SoldFor: finalPrice,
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
                                teams: teamsResp?.success ? teamsResp.data : null,
                                players: playersResp?.success ? playersResp.data : null,
                            })
                        );
                        dispatch(setLocalStorage());
                    }
                }
            }
        } finally {
            setIsSubmitting(false);
            setShowModal(false);
        }
    };

    return (
        <Modal
            className="text-center"
            show={show}
            onHide={() => !isSubmitting && setShowModal(false)}
        >
            <Modal.Header className="justify-content-center">
                <Modal.Title className="fs-2">Assign player to team</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                <Form className={`${styles['form-wrapper']}`} onSubmit={handleSubmit}>
                    <Form.Group
                        className={`${styles['form-group']} ${styles['form-wrapper']} mb-4`}
                    >
                        <Form.Label className={`${styles['form-label']}`}>
                            Select player to be assigned
                        </Form.Label>
                        <Form.Control
                            className={`${styles['fs-2']}`}
                            as="select"
                            value={selectedPlayerId}
                            onChange={(e) => {
                                const val = e.target.value;
                                setSelectedPlayerId(val);
                                const foundPlayer =
                                    playersToShow.find((obj) => getEntityId(obj) === val) || null;
                                setSelectedPlayerObj(foundPlayer);
                                if (!val) {
                                    setSelectedTeamId('');
                                    setSelectedTeamObj(null);
                                }
                            }}
                        >
                            <option value="">--select--</option>
                            {playersToShow.map((item) => {
                                const id = getEntityId(item);
                                return (
                                    <option key={id} value={id}>
                                        {item.Name}
                                    </option>
                                );
                            })}
                        </Form.Control>
                    </Form.Group>

                    {selectedPlayerId && (
                        <Form.Group className={`${styles['form-group']} mb-4`}>
                            <Form.Label className={`${styles['form-label']}`}>
                                Assign to which team ?
                            </Form.Label>
                            <Form.Control
                                className={`${styles['fs-2']}`}
                                as="select"
                                value={selectedTeamId}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setSelectedTeamId(val);
                                    const foundTeam =
                                        initialTeamList.find((obj) => getEntityId(obj) === val) ||
                                        null;
                                    setSelectedTeamObj(foundTeam);
                                }}
                            >
                                <option value="">--select--</option>
                                {initialTeamList.map((item) => {
                                    const id = getEntityId(item);
                                    return (
                                        <option key={id} value={id}>
                                            {item.Name}
                                            {item.TeamName ? ` (${item.TeamName})` : ''}
                                        </option>
                                    );
                                })}
                            </Form.Control>
                        </Form.Group>
                    )}

                    {selectedTeamId && selectedTeamObj && (
                        <div className={`${styles['sold-for']} mb-4`}>
                            <div className={`${!canBuyPlayer ? styles['red'] : ''}`}>
                                Spent: {selectedTeamAmountUsed}/{selectedTeamMaxBudget}
                            </div>
                            <div>|</div>
                            <div>Buy for:</div>
                            <input
                                className={styles.priceInput}
                                type="number"
                                min="1"
                                max={maxAllowedPrice}
                                name="sold-for"
                                value={soldFor}
                                onChange={(e) => setSoldFor(e.target.value)}
                            />
                        </div>
                    )}

                    {selectedPlayerId && selectedTeamId && !canBuyPlayer && (
                        <div className={`${styles['red']} mb-3`} style={{ fontSize: '0.9em' }}>
                            {!isPriceValid
                                ? 'Enter a valid amount greater than 0.'
                                : exceedsMaxBid
                                ? `Exceeds maximum bid price (${MAX_BID_PRICE}).`
                                : `Exceeds available balance (${availableBalance}).`}
                        </div>
                    )}

                    {selectedPlayerId && selectedTeamId && canBuyPlayer && (
                        <Button type="submit" disabled={isSubmitting}>
                            {isSubmitting ? 'Assigning...' : 'Submit'}
                        </Button>
                    )}
                </Form>
            </Modal.Body>
        </Modal>
    );
};

const MoreOption = () => {
    const [moreOptionsList, openMoreOptionsList] = useState(false);

    return (
        <div className={`${styles['container']}`}>
            <button
                type="button"
                className={styles.triggerBtn}
                title="Direct Assign / Find Player"
                aria-label="Direct Assign Player"
                onClick={() => openMoreOptionsList(true)}
            >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <line x1="19" y1="8" x2="19" y2="14" />
                    <line x1="22" y1="11" x2="16" y2="11" />
                </svg>
            </button>
            {moreOptionsList && (
                <AssignDirectModal show={moreOptionsList} setShowModal={openMoreOptionsList} />
            )}
        </div>
    );
};

export default MoreOption;
