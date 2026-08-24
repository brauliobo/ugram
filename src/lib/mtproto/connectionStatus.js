export var ConnectionStatus;
(function (ConnectionStatus) {
    ConnectionStatus[ConnectionStatus["Connected"] = 0] = "Connected";
    ConnectionStatus[ConnectionStatus["Connecting"] = 1] = "Connecting";
    ConnectionStatus[ConnectionStatus["Closed"] = 2] = "Closed";
    ConnectionStatus[ConnectionStatus["TimedOut"] = 3] = "TimedOut";
})(ConnectionStatus || (ConnectionStatus = {}));
;
