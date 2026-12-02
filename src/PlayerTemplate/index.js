import React, { useEffect, useState } from 'react';
import './index.css';
import { Alert, Modal, Button, Row, Col } from 'react-bootstrap';
import { useSelector, useDispatch } from 'react-redux';
import {
	setCurrentBidPrice,
	nextPlayerAction,
	handlePendingList,
	getLocalStorage,
	setLocalStorage,
	setfetcherFlag,
	clearStatusMessage,
} from '../redux/storeSlice';
import MoreOption from './MoreOption';
import PlayerSearchAutocomplete from './PlayerSearchAutocomplete';
import ReactPlayer from 'react-player';
import CountUp from 'react-countup';
import { API_BASED_APP, getEntityId, isPlayerSold } from '../helpers';
import { getPendingPlayers, updatePlayerList } from '../services';

const ConfirmfetchHistoryModal = ({ show, handleYes, handleNo, setShowModal }) => {
	return (
		<Modal className="text-center" show={show} onHide={() => setShowModal(false)}>
			<Modal.Header className="justify-content-center">
				<Modal.Title className="fs-2">Confirm ?</Modal.Title>
			</Modal.Header>

			<Modal.Body>
				<p className="fs-2">Are you sure you want to fetch from history?</p>
			</Modal.Body>

			<Modal.Footer className="justify-content-center">
				<Button className="fs-2" variant="primary" onClick={(e) => handleYes(e)}>
					Yes
				</Button>
				<Button className="fs-2" variant="secondary" onClick={handleNo}>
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
		>
			<Modal.Header className="justify-content-center">
				<Modal.Title className="fs-2">Confirm ?</Modal.Title>
			</Modal.Header>

			<Modal.Body>
				<p className="fs-2">Skip this player?</p>
				<p className="fs-2 fw-bold">
					<span className="clr-primary">
						{getEntityId(currentPlayer) ? currentPlayer.Name : 'Current Player'}
					</span>
				</p>
			</Modal.Body>

			<Modal.Footer className="justify-content-center">
				<Button
					size="sm"
					className="fs-2"
					variant="primary"
					disabled={isProcessing}
					onClick={(e) => handleYes(e)}
				>
					{isProcessing ? 'Skipping...' : 'Yes'}
				</Button>
				<Button
					size="sm"
					className="fs-2"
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
	if (player.Captain) badges.push('Captain');
	if (player.GameChanger) badges.push('Game Changer');
	if (player.Owner) badges.push('Owner');
	if (player.Gender === 'F') badges.push('Female');
	if (player.Gender === 'S') badges.push('Senior');
	return badges;
};

const PlayerPhotoCard = ({ currentPlayer, currentBidPrice, previousBidPrice }) => {
	const [imgFailed, setImgFailed] = useState(false);

	useEffect(() => {
		setImgFailed(false);
	}, [currentPlayer?.Photo, currentPlayer?._id]);

	const badges = getPlayerRoleBadges(currentPlayer);

	return (
		<div>
			<div className="current-bid-price">
				<CountUp start={previousBidPrice ?? 0} end={currentBidPrice} duration={1} />
			</div>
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
					<div
						className="d-flex flex-column justify-content-center align-items-center h-100 p-4 text-white"
						style={{
							background: 'linear-gradient(135deg, #0e0045 0%, #1c2c84 100%)',
							borderRadius: '10px',
						}}
					>
						<h2 className="fw-bold mb-2" style={{ fontSize: '2.5rem' }}>
							{currentPlayer?.Name || 'Player'}
						</h2>
						{currentPlayer?.Age && (
							<div style={{ fontSize: '1.3rem', opacity: 0.9 }}>
								Age: {currentPlayer.Age}
							</div>
						)}
						{badges.length > 0 && (
							<div className="mt-3 d-flex gap-2 flex-wrap justify-content-center">
								{badges.map((badge) => (
									<span
										key={badge}
										className="badge bg-warning text-dark"
										style={{ fontSize: '1rem' }}
									>
										{badge}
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
			height="450px"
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
		<div className="react-player-wrapper">
			<VideoPlayer
				playerHasProfileVideo={playerHasProfileVideo}
				onVideoError={() => setVideoFailed(true)}
			/>
			<div className="current-bid-price">
				<CountUp start={previousBidPrice ?? 0} end={currentBidPrice} duration={1} />
			</div>
		</div>
	);
};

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
		playerIndexFromJson,
		statusMessage,
	} = useSelector((state) => state.store);

	const [showModal, setShowModal] = useState(false);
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

		// If no player is currently on screen, directly load the next unsold player
		if (!currentPlayer) {
			dispatch(nextPlayerAction());
			dispatch(setLocalStorage());
			return;
		}

		// Otherwise confirm before skipping the active player into pending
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

	const masterList =
		Array.isArray(allPlayers) && allPlayers.length > 0 ? allPlayers : initialPlayerList;
	const unsoldCount = masterList.filter(
		(p) => !isPlayerSold(p, soldPlayers, initialTeamList)
	).length;
	const isLoading = !isInitialized && initialPlayerList.length === 0 && initialTeamList.length === 0;
	const playerHasProfileVideo = Boolean(currentPlayer?.Video);
	const canStartPending = shouldStartForPending && pendingPlayers.length > 0;

	const alertVariantMap = {
		error: 'danger',
		danger: 'danger',
		warning: 'warning',
		success: 'success',
		info: 'info',
	};

	const actionControlsBlock = (
		<>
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

			<PlayerSearchAutocomplete />
		</>
	);

	return (
		<div className="container left-c" style={{ paddingTop: '10px' }}>
			{statusMessage?.text && (
				<Alert
					variant={alertVariantMap[statusMessage.type] || 'info'}
					dismissible
					onClose={() => dispatch(clearStatusMessage())}
					className="py-2 px-3 mb-2 text-start"
					style={{ fontSize: '0.9rem' }}
				>
					{statusMessage.text}
				</Alert>
			)}

			{!currentPlayer ? (
				<div className="rowX upper-row">
					<div
						className="d-flex flex-column justify-content-center align-items-center p-4 text-white mb-3"
						style={{
							minHeight: '360px',
							background: 'rgba(14, 0, 69, 0.85)',
							borderRadius: '12px',
						}}
					>
						{isLoading ? (
							<h3>Loading auction data...</h3>
						) : unsoldCount === 0 ? (
							<>
								<h2 className="fw-bold mb-2">Auction Complete</h2>
								<p className="mb-0" style={{ fontSize: '1.1rem' }}>
									All {soldPlayers.length} players have been auctioned.
								</p>
							</>
						) : roundCompleted && pendingPlayers.length > 0 ? (
							<>
								<h2 className="fw-bold mb-2">Round {roundNumber} Complete</h2>
								<p className="mb-3" style={{ fontSize: '1.2rem' }}>
									{pendingPlayers.length} skipped player
									{pendingPlayers.length === 1 ? '' : 's'} ready for the next round.
								</p>
								<Button
									variant="warning"
									size="lg"
									disabled={isProcessing}
									onClick={handlePendingListStartClick}
								>
									Start pending player&apos;s auction ({pendingPlayers.length})
								</Button>
							</>
						) : (
							<>
								<h2 className="fw-bold mb-2">Select a Player to Auction</h2>
								<p className="mb-3" style={{ fontSize: '1.05rem', opacity: 0.9 }}>
									Search and pick a player from the dropdown below to start bidding.
								</p>
								<div className="d-flex gap-3 flex-wrap justify-content-center mb-2">
									<span className="badge bg-info text-dark fs-6">
										Unsold: {unsoldCount}
									</span>
									<span className="badge bg-success fs-6">
										Sold: {soldPlayers.length}
									</span>
									{pendingPlayers.length > 0 && (
										<span className="badge bg-warning text-dark fs-6">
											Pending: {pendingPlayers.length}
										</span>
									)}
								</div>
								{lastPlayerBought && (
									<div
										className="mt-3 px-3 py-2"
										style={{
											background: 'rgba(255, 255, 255, 0.12)',
											borderRadius: '8px',
											fontSize: '0.95rem',
										}}
									>
										Last Sold: <strong>{lastPlayerBought.Name}</strong>
										{lastPlayerBought.SoldToTeam
											? ` → ${lastPlayerBought.SoldToTeam}`
											: ''}{' '}
										({lastPlayerBought.SoldFor})
									</div>
								)}
							</>
						)}
					</div>

					<div className="col player-info pl-0">
						<Row className="slider-btns mb-3 align-items-center">
							<Col sm={2}>
								<MoreOption playerHasProfileVideo={false} />
							</Col>
							<Col className="text-white text-start" style={{ fontSize: '0.95rem' }}>
								Round {roundNumber} &bull; Unsold: {unsoldCount} &bull; Pending:{' '}
								{pendingPlayers.length}
							</Col>
						</Row>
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
						<Row className="slider-btns mb-4">
							<Col className="numeric-row">
								<Row className="gap-1 btns-c">
									<Col sm={1}>
										<MoreOption playerHasProfileVideo={playerHasProfileVideo} />
									</Col>
									<Col className="horiz-btn-col px-0">
										<Button
											className="five-btn"
											onClick={() =>
												dispatch(setCurrentBidPrice(currentBidPrice - 50))
											}
										>
											-50
										</Button>
									</Col>
									<Col className="horiz-btn-col px-0">
										<Button
											className="five-btn"
											onClick={() =>
												dispatch(setCurrentBidPrice(currentBidPrice - 10))
											}
										>
											-10
										</Button>
									</Col>
									<Col className="horiz-btn-col px-0">
										<Button
											className="five-btn"
											onClick={() =>
												dispatch(setCurrentBidPrice(currentBidPrice - 5))
											}
										>
											-5
										</Button>
									</Col>
									<Col className="horiz-btn-col col-2 px-0">
										<div>
											<Row>
												<Col className="px-0">
													<Button
														className="one-btn"
														onClick={() =>
															dispatch(
																setCurrentBidPrice(
																	currentBidPrice - 1
																)
															)
														}
													>
														-
													</Button>
												</Col>
												<Col className="px-0">
													<Button
														className="one-btn"
														onClick={() =>
															dispatch(
																setCurrentBidPrice(
																	currentBidPrice + 1
																)
															)
														}
													>
														+
													</Button>
												</Col>
											</Row>
										</div>
									</Col>
									<Col className="horiz-btn-col px-0">
										<Button
											className="five-btn"
											onClick={() =>
												dispatch(setCurrentBidPrice(currentBidPrice + 5))
											}
										>
											+5
										</Button>
									</Col>
									<Col className="horiz-btn-col px-0">
										<Button
											className="five-btn"
											onClick={() =>
												dispatch(setCurrentBidPrice(currentBidPrice + 10))
											}
										>
											+10
										</Button>
									</Col>
									<Col className="horiz-btn-col px-0">
										<Button
											className="five-btn"
											onClick={() =>
												dispatch(setCurrentBidPrice(currentBidPrice + 50))
											}
										>
											+50
										</Button>
									</Col>
								</Row>
							</Col>
						</Row>

						<div
							className="text-white mb-2 px-2 py-1 d-flex justify-content-between align-items-center"
							style={{
								background: 'rgba(14, 0, 69, 0.7)',
								borderRadius: '6px',
								fontSize: '0.85rem',
							}}
						>
							<span className="fw-bold">{currentPlayer.Name}</span>
							<span>
								Round {roundNumber} &bull;{' '}
								{playerIndexFromJson >= 0
									? `${Math.min(
										playerIndexFromJson + 1,
										initialPlayerList.length
									)}/${initialPlayerList.length}`
									: `Unsold: ${unsoldCount}`}{' '}
								&bull; Pending: {pendingPlayers.length}
							</span>
						</div>

						{actionControlsBlock}
					</div>
				</div>
			)}

			<Row className="mt-2">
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
			</Row>
		</div>
	);
};

export default PlayerCard;
