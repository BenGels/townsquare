import Vue from "vue";
import App from "./App";
import "./i18n";
import store from "./store";
import { library } from "@fortawesome/fontawesome-svg-core";
import { fas } from "@fortawesome/free-solid-svg-icons";
import { fab } from "@fortawesome/free-brands-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome";

const faIcons = [
  "AddressCard",
  "BookOpen",
  "BookDead",
  "Bell",
  "BroadcastTower",
  "Chair",
  "Check",
  "CheckSquare",
  "CloudMoon",
  "Cog",
  "Comment",
  "Comments",
  "Copy",
  "Clipboard",
  "Dice",
  "Dragon",
  "ExchangeAlt",
  "ExclamationTriangle",
  "Eye",
  "EyeSlash",
  "FileCode",
  "FileUpload",
  "Font",
  "HandPaper",
  "HandPointRight",
  "Heartbeat",
  "Image",
  "Link",
  "Lock",
  "Microphone",
  "MicrophoneSlash",
  "MinusCircle",
  "PeopleArrows",
  "Phone",
  "PhoneSlash",
  "PlusCircle",
  "Question",
  "Random",
  "RedoAlt",
  "Reply",
  "Scroll",
  "Search",
  "SearchMinus",
  "SearchPlus",
  "Skull",
  "Square",
  "TheaterMasks",
  "ThumbsDown",
  "ThumbsUp",
  "PaperPlane",
  "Times",
  "TimesCircle",
  "TrashAlt",
  "Undo",
  "User",
  "UserEdit",
  "UserFriends",
  "Users",
  "VenusMars",
  "Video",
  "VideoSlash",
  "VolumeUp",
  "VolumeMute",
  "VoteYea",
  "WindowMaximize",
  "WindowMinimize"
];
const fabIcons = ["Github", "Discord"];
library.add(
  ...faIcons.map(i => fas["fa" + i]),
  ...fabIcons.map(i => fab["fa" + i])
);
Vue.component("font-awesome-icon", FontAwesomeIcon);
Vue.config.productionTip = false;

new Vue({
  render: h => h(App),
  store
}).$mount("#app");
