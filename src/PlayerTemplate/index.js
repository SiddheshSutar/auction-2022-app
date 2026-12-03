import React, { useEffect, useRef, useState } from 'react';
import './index.css';
import { Alert, Modal, Button } from 'react-bootstrap';
import { useSelector, useDispatch } from 'react-redux';
import {
	setCurrentBidPrice,
	nextPlayerAction,
	handlePendingList,
	getLocalStorage,
	setLocalStorage,
	setfetcherFlag,
	clearStatusMessage,
	resetAuction,
} from '../redux/storeSlice';
import teams_list from '../externalLists/ListOfTeams';
import players_list from '../externalLists/ListOfPlayersLatest';
import { cloneDeep } from 'lodash';
import MoreOption from './MoreOption';
import PlayerSearchAutocomplete from './PlayerSearchAutocomplete';
import ReactPlayer from 'react-player';
import CountUp from 'react-countup';
import { API_BASED_APP, MAX_BID_PRICE, getEntityId, isPlayerSold } from '../helpers';
import { getPendingPlayers, updatePlayerList } from '../services';

const ConfirmResetModal = ({ show, handleYes, handleNo, setShowModal }) => {
	return (
		<Modal className="text-center" show={show} onHide={() => setShowModal(false)} centered>
			<Modal.Header className="justify-content-center">
				<Modal.Title className="fs-2">Reset Auction?</Modal.Title>
			</Modal.Header>

			<Modal.Body>
				<p className="fs-5 mb-2 modal-body-text">
					Clear all sold players, team budgets, and saved browser data?
				</p>
				<p className="small modal-warning-text mb-0">
					This resets the auction back to the initial local team and player lists.
				</p>
			</Modal.Body>

			<Modal.Footer className="justify-content-center">
				<Button variant="danger" onClick={handleYes}>
					Yes, Reset
				</Button>
				<Button variant="secondary" onClick={handleNo}>
					Cancel
				</Button>
			</Modal.Footer>
		</Modal>
	);
};

const ConfirmfetchHistoryModal = ({ show, handleYes, handleNo, setShowModal }) => {
	return (
		<Modal className="text-center" show={show} onHide={() => setShowModal(false)} centered>
			<Modal.Header className="justify-content-center">
				<Modal.Title className="fs-2">Restore History?</Modal.Title>
			</Modal.Header>

			<Modal.Body>
				<p className="fs-5 mb-0 modal-body-text">Are you sure you want to fetch from history?</p>
			</Modal.Body>

			<Modal.Footer className="justify-content-center">
				<Button variant="primary" onClick={(e) => handleYes(e)}>
					Yes
				</Button>
				<Button variant="secondary" onClick={handleNo}>
					No
				</Button>
			</Modal.Footer>
		</Modal>
	);
};

const ConfirmFetchNextModal = ({ show, handleYes, handleNo, setShowModal, isProcessing }) => {
	const currentPlayer = useSelector((state) => state.store.currentPlayer);

	return (
		<Modal
			className="text-center"
			show={show}
			onHide={() => !isProcessing && setShowModal(false)}
			centered
		>
			<Modal.Header className="justify-content-center">
				<Modal.Title className="fs-2">Skip Player?</Modal.Title>
			</Modal.Header>

			<Modal.Body>
				<p className="fs-5 mb-2 modal-body-text">Skip this player?</p>
				<p className="fs-3 fw-bold mb-0">
					<span className="clr-primary">
						{getEntityId(currentPlayer) ? currentPlayer.Name : 'Current Player'}
					</span>
				</p>
			</Modal.Body>

			<Modal.Footer className="justify-content-center">
				<Button
					variant="primary"
					disabled={isProcessing}
					onClick={(e) => handleYes(e)}
				>
					{isProcessing ? 'Skipping...' : 'Yes'}
				</Button>
				<Button
					variant="secondary"
					disabled={isProcessing}
					onClick={handleNo}
				>
					No
				</Button>
			</Modal.Footer>
		</Modal>
	);
};

const getPlayerRoleBadges = (player) => {
	if (!player) return [];
	const badges = [];
	if (player.Captain) badges.push({ label: 'Captain', cls: 'role-pill-captain' });
	if (player.GameChanger) badges.push({ label: 'Game Changer', cls: 'role-pill-gc' });
	if (player.Owner) badges.push({ label: 'Owner', cls: 'role-pill-owner' });
	if (player.Gender === 'F') badges.push({ label: 'Female', cls: 'role-pill-female' });
	if (player.Gender === 'S') badges.push({ label: 'Senior', cls: 'role-pill-senior' });
	return badges;
};

const getInitials = (name) => {
	const parts = String(name || 'P').trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return 'P';
	if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
	return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const BidPriceTicker = ({ currentBidPrice, previousBidPrice }) => {
	const prevRef = useRef(currentBidPrice);
	const [pulse, setPulse] = useState({ dir: null, delta: 0, tick: 0 });

	useEffect(() => {
		const prev = prevRef.current;
		if (currentBidPrice !== prev) {
			const delta = currentBidPrice - prev;
			setPulse((p) => ({
				dir: delta > 0 ? 'up' : 'down',
				delta,
				tick: p.tick + 1,
			}));
			prevRef.current = currentBidPrice;
		}
	}, [currentBidPrice]);

	const isMaxBid = currentBidPrice >= MAX_BID_PRICE;
	const animVariant =
		pulse.tick > 0 && pulse.dir
			? `bid-bump-${pulse.dir}-${pulse.tick % 2 === 0 ? 'a' : 'b'}`
			: '';

	return (
		<div
			className={`current-bid-price ${animVariant} ${
				isMaxBid ? 'bid-max-reached' : ''
			}`}
		>
			{pulse.tick > 0 && pulse.delta !== 0 && (
				<span
					key={`delta-${pulse.tick}`}
					className={`bid-delta-pill ${
						pulse.delta > 0 ? 'bid-delta-up' : 'bid-delta-down'
					}`}
					aria-hidden="true"
				>
					{pulse.delta > 0 ? `+${pulse.delta}` : pulse.delta}
				</span>
			)}
			{pulse.tick > 0 && (
				<span
					key={`ring-${pulse.tick}`}
					className={`bid-pulse-ring ${
						pulse.dir === 'up' ? 'bid-pulse-ring-up' : 'bid-pulse-ring-down'
					}`}
					aria-hidden="true"
				/>
			)}
			<span className="bid-shimmer-track" aria-hidden="true" />
			<span className="bid-ticker-label">
				{isMaxBid ? `Max Bid (${MAX_BID_PRICE})` : 'Current Bid'}
			</span>
			<span className="bid-ticker-value">
				<CountUp start={previousBidPrice ?? 0} end={currentBidPrice} duration={0.65} />
			</span>
		</div>
	);
};

const PlayerPhotoCard = ({ currentPlayer, currentBidPrice, previousBidPrice }) => {
	const [imgFailed, setImgFailed] = useState(false);

	useEffect(() => {
		setImgFailed(false);
	}, [currentPlayer?.Photo, currentPlayer?._id]);

	const badges = getPlayerRoleBadges(currentPlayer);

	return (
		<div
			className={`player-stage-frame ${
				currentPlayer?.GameChanger ? 'stage-game-changer' : ''
			}`}
		>
			<BidPriceTicker
				currentBidPrice={currentBidPrice}
				previousBidPrice={previousBidPrice}
			/>
			<div
				id="player-image-div"
				className={`pr-0 ${currentPlayer?.GameChanger ? 'game-changer' : ''}`}
			>
				{!imgFailed && currentPlayer?.Photo ? (
					<img
						id="player-photo"
						className={currentPlayer?.GameChanger ? 'game-changer' : ''}
						src={currentPlayer.Photo}
						alt={currentPlayer.Name || 'Player'}
						loading="eager"
						onError={() => setImgFailed(true)}
					/>
				) : (
					<div className="player-fallback-card">
						<div className="player-fallback-initials">
							{getInitials(currentPlayer?.Name)}
						</div>
						<h2 className="fw-bold mb-1" style={{ fontSize: '2rem' }}>
							{currentPlayer?.Name || 'Player'}
						</h2>
						{currentPlayer?.Age && (
							<div className="player-fallback-age">
								Age: {currentPlayer.Age}
							</div>
						)}
						{badges.length > 0 && (
							<div className="mt-3 d-flex gap-2 flex-wrap justify-content-center">
								{badges.map((badge) => (
									<span
										key={badge.label}
										className={`role-pill ${badge.cls}`}
										style={{ fontSize: '0.8rem', padding: '4px 12px' }}
									>
										{badge.label}
									</span>
								))}
							</div>
						)}
					</div>
				)}
			</div>
		</div>
	);
};

const VideoPlayer = ({ playerHasProfileVideo, onVideoError }) => {
	const [playing, setPlaying] = useState(false);

	useEffect(() => {
		setPlaying(false);
		const timer = setTimeout(() => {
			setPlaying(true);
		}, 1500);

		return () => clearTimeout(timer);
	}, [playerHasProfileVideo]);

	return (
		<ReactPlayer
			key={playerHasProfileVideo}
			url={playerHasProfileVideo}
			muted={true}
			controls={false}
			playing={playing}
			width="100%"
			height="100%"
			onError={onVideoError}
		/>
	);
};

const VideoUpperRow = ({
	playerHasProfileVideo,
	currentPlayer,
	currentBidPrice,
	previousBidPrice,
}) => {
	const [videoFailed, setVideoFailed] = useState(false);

	useEffect(() => {
		setVideoFailed(false);
	}, [playerHasProfileVideo, currentPlayer?._id]);

	if (videoFailed || !playerHasProfileVideo) {
		return (
			<PlayerPhotoCard
				currentPlayer={currentPlayer}
				currentBidPrice={currentBidPrice}
				previousBidPrice={previousBidPrice}
			/>
		);
	}

	return (
		<div
			className={`player-stage-frame ${
				currentPlayer?.GameChanger ? 'stage-game-changer' : ''
			}`}
		>
			<div className="react-player-wrapper">
				<VideoPlayer
					playerHasProfileVideo={playerHasProfileVideo}
					onVideoError={() => setVideoFailed(true)}
				/>
				<BidPriceTicker
					currentBidPrice={currentBidPrice}
					previousBidPrice={previousBidPrice}
				/>
			</div>
		</div>
	);
};

const StageEmblemIcon = ({ isComplete }) =>
	isComplete ? (
		<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
			<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
			<path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
			<path d="M4 22h16" />
			<path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
			<path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
			<path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
		</svg>
	) : (
		<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
			<path d="m14.5 12.5-8 8a2.119 2.119 0 1 1-3-3l8-8" />
			<path d="m16 16 6-6" />
			<path d="m8 8 6-6" />
			<path d="m9 7 8 8" />
			<path d="m21 11-8-8" />
		</svg>
	);

const PlayerCard = () => {
	const dispatch = useDispatch();

	const {
		currentBidPrice,
		previousBidPrice,
		currentPlayer,
		shouldStartForPending,
		roundCompleted,
		initialPlayerList,
		allPlayers,
		initialTeamList,
		soldPlayers,
		lastPlayerBought,
		disableNext,
		doneFetchingFromLocal,
		pendingPlayers,
		isApiMode,
		isInitialized,
		roundNumber,
		statusMessage,
	} = useSelector((state) => state.store);

	const [showModal, setShowModal] = useState(false);
	const [showResetModal, setShowResetModal] = useState(false);
	const [showNextFetchModal, setShowNextFetchModal] = useState(false);
	const [isProcessing, setIsProcessing] = useState(false);

	// Close history modal when localStorage restore finishes
	useEffect(() => {
		if (showModal && doneFetchingFromLocal) {
			dispatch(setfetcherFlag(false));
			setShowModal(false);
		}
	}, [doneFetchingFromLocal, showModal, dispatch]);

	const handleNextPlayer = async (e) => {
		if (e?.preventDefault) e.preventDefault();
		if (isProcessing) return;

		setIsProcessing(true);
		const skippedPlayer = currentPlayer;
		const skippedPlayerId = getEntityId(skippedPlayer);

		try {
			dispatch(nextPlayerAction());
			dispatch(setLocalStorage());

			if (API_BASED_APP && isApiMode && skippedPlayerId) {
				await updatePlayerList({
					data: [
						{
							_id: skippedPlayerId,
							pending: true,
						},
					],
				});
			}
		} finally {
			setIsProcessing(false);
			setShowNextFetchModal(false);
		}
	};

	const handleNextButtonClick = (e) => {
		if (e?.preventDefault) e.preventDefault();
		if (disableNext || isProcessing) return;

		if (!currentPlayer) {
			dispatch(nextPlayerAction());
			dispatch(setLocalStorage());
			return;
		}

		setShowNextFetchModal(true);
	};

	const handlePendingListStartClick = async () => {
		if (isProcessing) return;
		setIsProcessing(true);

		try {
			if (API_BASED_APP && isApiMode) {
				const resp = await getPendingPlayers();
				if (resp?.success && Array.isArray(resp.data) && resp.data.length > 0) {
					dispatch(handlePendingList(resp.data));
				} else {
					dispatch(handlePendingList());
				}
			} else {
				dispatch(handlePendingList());
			}
			dispatch(setLocalStorage());
		} finally {
			setIsProcessing(false);
		}
	};

	const handleHistoryFetch = () => {
		dispatch(getLocalStorage());
	};

	const handleResetAuction = () => {
		dispatch(
			resetAuction({
				teams: cloneDeep(teams_list),
				players: cloneDeep(players_list),
				isApiMode,
			})
		);
		setShowResetModal(false);
	};

	const masterList =
		Array.isArray(allPlayers) && allPlayers.length > 0 ? allPlayers : initialPlayerList;
	const unsoldCount = masterList.filter(
		(p) => !isPlayerSold(p, soldPlayers, initialTeamList)
	).length;
	const isLoading = !isInitialized && initialPlayerList.length === 0 && initialTeamList.length === 0;
	const playerHasProfileVideo = Boolean(currentPlayer?.Video);
	const canStartPending = shouldStartForPending && pendingPlayers.length > 0;
	const activeBadges = getPlayerRoleBadges(currentPlayer);

	const alertVariantMap = {
		error: 'danger',
		danger: 'danger',
		warning: 'warning',
		success: 'success',
		info: 'info',
	};

	const actionControlsBlock = (
		<div className="add-on-btns-row" style={{ display: 'none' }}>
			<Button
				size="sm"
				className="bg-color-secn-btn"
				onClick={() => setShowModal(true)}
			>
				Fetch From history ?
			</Button>
			<Button
				size="sm"
				className="bg-color-secn-btn"
				disabled={!canStartPending || isProcessing}
				onClick={handlePendingListStartClick}
			>
				Start pending player&apos;s auction
				{pendingPlayers.length > 0 ? ` (${pendingPlayers.length})` : ''}
			</Button>
			<Button
				size="sm"
				className="bg-color-secn-btn width-inherit"
				disabled={disableNext || isProcessing}
				onClick={handleNextButtonClick}
			>
				Next Player
			</Button>
		</div>
	);

	return (
		<div className="left-column">
			<div className="left-brand-header">
				<img
					src={`${process.env.PUBLIC_URL}/SSPL_logo.jpeg`}
					alt="SSPL Logo"
					className="studio-logo"
				/>
				<div className="left-brand-details">
					<div className="left-brand-text">
						<span className="left-brand-title">SSPL Auction</span>
						<span className="left-brand-subtitle">
							<span className="live-dot" />
							<span>Premier Auction</span>
						</span>
					</div>
					<div className="studio-header-right">
						<div className="studio-round-pill">
							Round {roundNumber} &bull; {soldPlayers.length}/{masterList.length} Sold
						</div>
						{!API_BASED_APP && (
							<button
								type="button"
								className="studio-reset-btn"
								title="Reset auction & clear saved browser data"
								aria-label="Reset Auction"
								onClick={() => setShowResetModal(true)}
							>
								Reset
							</button>
						)}
					</div>
				</div>
			</div>

			<div className="container left-c">

			{statusMessage?.text && (
				<Alert
					variant={alertVariantMap[statusMessage.type] || 'info'}
					dismissible
					onClose={() => dispatch(clearStatusMessage())}
					className="auction-status-alert py-2 px-3 mb-2 text-start"
				>
					{statusMessage.text}
				</Alert>
			)}

			{!currentPlayer ? (
				<div className="rowX upper-row">
					<div className="stage-hero-card">
						<div className="stage-emblem">
							<StageEmblemIcon isComplete={!isLoading && unsoldCount === 0} />
						</div>

						{isLoading ? (
							<h3 className="stage-hero-title">Loading auction data...</h3>
						) : unsoldCount === 0 ? (
							<>
								<h2 className="stage-hero-title">Auction Complete</h2>
								<p className="stage-hero-sub">
									All {soldPlayers.length} players have been auctioned across all squads.
								</p>
							</>
						) : roundCompleted && pendingPlayers.length > 0 ? (
							<>
								<h2 className="stage-hero-title">Round {roundNumber} Complete</h2>
								<p className="stage-hero-sub">
									{pendingPlayers.length} skipped player
									{pendingPlayers.length === 1 ? '' : 's'} ready for the next round.
								</p>
								<Button
									variant="warning"
									size="lg"
									className="fw-bold mb-3"
									disabled={isProcessing}
									onClick={handlePendingListStartClick}
								>
									Start pending player&apos;s auction ({pendingPlayers.length})
								</Button>
							</>
						) : (
							<>
								<h2 className="stage-hero-title">Select a Player to Auction</h2>
								<p className="stage-hero-sub">
									Search by name or use category shortcuts below to bring a player to the stage.
								</p>
							</>
						)}

						{!isLoading && (
							<div className="kpi-grid">
								<div className="kpi-tile kpi-unsold">
									<span className="kpi-value">{unsoldCount}</span>
									<span className="kpi-label">Unsold</span>
								</div>
								<div className="kpi-tile kpi-sold">
									<span className="kpi-value">{soldPlayers.length}</span>
									<span className="kpi-label">Sold</span>
								</div>
								<div className="kpi-tile kpi-pending">
									<span className="kpi-value">{pendingPlayers.length}</span>
									<span className="kpi-label">Pending</span>
								</div>
							</div>
						)}

						{lastPlayerBought && (
							<div className="last-sold-ticker">
								Last Sold: <strong>{lastPlayerBought.Name}</strong>
								{lastPlayerBought.SoldToTeam
									? ` → ${lastPlayerBought.SoldToTeam}`
									: ''}{' '}
								for <strong>{lastPlayerBought.SoldFor}</strong>
							</div>
						)}
					</div>

					<div className="col player-info pl-0">
						<div className="stage-toolbar-row">
							<MoreOption playerHasProfileVideo={false} />
							<div className="stage-toolbar-stats">
								Round {roundNumber} &bull; Unsold: {unsoldCount} &bull; Pending:{' '}
								{pendingPlayers.length}
							</div>
							<PlayerSearchAutocomplete />
						</div>
						{actionControlsBlock}
					</div>
				</div>
			) : (
				<div className={`rowX upper-row ${playerHasProfileVideo ? 'upper-has-video' : ''}`}>
					{playerHasProfileVideo ? (
						<VideoUpperRow
							playerHasProfileVideo={currentPlayer.Video}
							currentPlayer={currentPlayer}
							currentBidPrice={currentBidPrice}
							previousBidPrice={previousBidPrice}
						/>
					) : (
						<PlayerPhotoCard
							currentPlayer={currentPlayer}
							currentBidPrice={currentBidPrice}
							previousBidPrice={previousBidPrice}
						/>
					)}

					<div className="col player-info pl-0">
						<div className="player-identity-bar">
							<div className="player-identity-name">{currentPlayer.Name}</div>
							<div className="player-identity-meta">
								{activeBadges.map((b) => (
									<span key={b.label} className={`role-pill ${b.cls}`}>
										{b.label}
									</span>
								))}
								{currentPlayer.Age && <span>Age {currentPlayer.Age}</span>}
								<PlayerSearchAutocomplete />
							</div>
						</div>

						<div className="bid-controls-dock">
							<MoreOption playerHasProfileVideo={playerHasProfileVideo} />
							<div className="bid-controls-buttons">
								<Button
									className="bid-btn bid-btn-dec"
									disabled={currentBidPrice <= 0}
									onClick={() => dispatch(setCurrentBidPrice(currentBidPrice - 50))}
								>
									-50
								</Button>
								<Button
									className="bid-btn bid-btn-dec"
									disabled={currentBidPrice <= 0}
									onClick={() => dispatch(setCurrentBidPrice(currentBidPrice - 10))}
								>
									-10
								</Button>
								<Button
									className="bid-btn bid-btn-dec"
									disabled={currentBidPrice <= 0}
									onClick={() => dispatch(setCurrentBidPrice(currentBidPrice - 5))}
								>
									-5
								</Button>
								<Button
									className="bid-btn bid-btn-step"
									disabled={currentBidPrice <= 0}
									onClick={() => dispatch(setCurrentBidPrice(currentBidPrice - 1))}
								>
									-
								</Button>
								<Button
									className="bid-btn bid-btn-step"
									disabled={currentBidPrice >= MAX_BID_PRICE}
									onClick={() => dispatch(setCurrentBidPrice(currentBidPrice + 1))}
								>
									+
								</Button>
								<Button
									className="bid-btn bid-btn-inc"
									disabled={currentBidPrice >= MAX_BID_PRICE}
									onClick={() => dispatch(setCurrentBidPrice(currentBidPrice + 5))}
								>
									+5
								</Button>
								<Button
									className="bid-btn bid-btn-inc"
									disabled={currentBidPrice >= MAX_BID_PRICE}
									onClick={() => dispatch(setCurrentBidPrice(currentBidPrice + 10))}
								>
									+10
								</Button>
								<Button
									className="bid-btn bid-btn-inc"
									disabled={currentBidPrice >= MAX_BID_PRICE}
									onClick={() => dispatch(setCurrentBidPrice(currentBidPrice + 50))}
								>
									+50
								</Button>
							</div>
						</div>

						{actionControlsBlock}
					</div>
				</div>
			)}

				{showResetModal && (
					<ConfirmResetModal
						show={showResetModal}
						handleYes={handleResetAuction}
						handleNo={() => setShowResetModal(false)}
						setShowModal={setShowResetModal}
					/>
				)}
				{showModal && (
					<ConfirmfetchHistoryModal
						show={showModal}
						handleYes={handleHistoryFetch}
						handleNo={() => setShowModal(false)}
						setShowModal={setShowModal}
					/>
				)}
				{showNextFetchModal && (
					<ConfirmFetchNextModal
						show={showNextFetchModal}
						handleYes={handleNextPlayer}
						handleNo={() => setShowNextFetchModal(false)}
						setShowModal={setShowNextFetchModal}
						isProcessing={isProcessing}
					/>
				)}
			</div>
		</div>
	);
};

export default PlayerCard;
