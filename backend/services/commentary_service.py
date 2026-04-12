"""
解说生成服务
"""
from adapters.dashscope import DashScopeAdapter
from models import RecognitionResult
from config import DASHSCOPE_API_KEY, PROXY


class CommentaryService:
    """解说生成服务"""
    
    PLATFORMS = {
        "kuaishou": {
            "name": "快手",
            "style": "接地气、口语化、情感充沛",
            "examples": ["老铁们看过来！", "这波操作太秀了！", "必须给我冲！", "家人们，谁懂啊！"]
        },
        "douyin": {
            "name": "抖音",
            "style": "时尚、年轻化、节奏快",
            "examples": ["姐妹们！", "这也太绝了吧！", "直接封神！", "不允许你还没看过！"]
        },
        "xiaohongshu": {
            "name": "小红书",
            "style": "精致、生活方式、有调性",
            "examples": ["姐妹们快码住！", "亲测有效！", "绝绝子！", "这个思路太棒了！"]
        },
        "bilibili": {
            "name": "B站",
            "style": "梗多、弹幕文化、知识性强",
            "examples": ["前方高能！", "禁止ky！", "弹幕护体！", "妙啊！", "格局打开！"]
        },
    }
    
    def __init__(self):
        self.adapter = DashScopeAdapter(api_key=DASHSCOPE_API_KEY, proxy=PROXY)
    
    def get_platforms(self) -> list:
        """获取支持的平台列表"""
        return [
            {"id": k, "name": v["name"], "style": v["style"]}
            for k, v in self.PLATFORMS.items()
        ]
    
    def generate(self, result: RecognitionResult, platform: str = "douyin") -> str:
        """生成平台风格解说"""
        return self.adapter.generate_commentary(result, platform)
