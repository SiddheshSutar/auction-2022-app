import "./App.css";
import PlayerCard from "./PlayerTemplate";
import TeamButtons from "./TeamButtons";
import { store } from "./store";
import { Provider } from "react-redux";
import "bootstrap/dist/css/bootstrap.min.css";
import ErrorBoundary from "./ErrBoundary";
import ApiCalls from "./ApiCalls";

function App({ customStore = store }) {
    return (
        <ErrorBoundary>
            <Provider store={customStore}>
                <div className="App">
                    <ApiCalls />
                    <div className="page-c">
                        <PlayerCard />
                        <TeamButtons />
                    </div>
                </div>
            </Provider>
        </ErrorBoundary>
    );
}

export default App;
